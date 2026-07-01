import type { Express, Request, Response } from "express";
import multer from "multer";
import fs from "node:fs/promises";
import { createReadStream } from "node:fs";
import path from "node:path";
import OpenAI, { toFile } from "openai";
import { getGenerationAudioPath, readGeneration } from "./storage.js";
import {
  assertSafeImageIndex,
  createTheaterJob,
  failTheaterJob,
  getTheaterJob,
  imagesDir,
  jobDir,
  listTheaterJobs,
  publicTheaterJob,
  safeExistingPathInsideJob,
  updateTheaterJob,
  type TheaterImageQuality,
  type TheaterJobImage,
  type TheaterOrientation,
} from "./theaterStore.js";
import {
  buildAssSubtitles,
  buildCaptionCues,
  fallbackCaptionCues,
  normalizeWhisperWords,
  type WhisperVerboseJson,
} from "./theaterCaptions.js";
import { createTheaterScenePlan, imageSizeForOrientation } from "./theaterPlanner.js";
import { ffprobeDuration, renderTheaterVideo, videoDimensionsForOrientation } from "./theaterFfmpeg.js";
import { normalizeTheaterSceneCount, normalizeTheaterStyle } from "../shared/theaterSpec.js";

const MAX_SOURCE_AUDIO_BYTES = 24 * 1024 * 1024;

type TheaterAudioSource =
  | { kind: "local"; path: string }
  | { kind: "remote"; url: string };

const theaterUpload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: MAX_SOURCE_AUDIO_BYTES,
    files: 1,
  },
});

const audioExtensions = new Set([".flac", ".mp3", ".mp4", ".mpeg", ".mpga", ".m4a", ".ogg", ".wav", ".webm"]);

export function attachTheaterRoutes(app: Express) {
  app.get("/api/theater/jobs", async (_req: Request, res: Response) => {
    try {
      const jobs = await listTheaterJobs();
      res.json({ jobs: jobs.map(publicTheaterJob) });
    } catch (error) {
      sendError(res, 500, error instanceof Error ? error.message : "Could not list theater jobs.");
    }
  });

  app.get("/api/theater/jobs/:id", async (req: Request, res: Response) => {
    try {
      const job = await getTheaterJob(routeParam(req.params.id));
      if (!job) return sendError(res, 404, "Theater job was not found.");
      res.json(publicTheaterJob(job));
    } catch (error) {
      sendError(res, 400, error instanceof Error ? error.message : "Could not read theater job.");
    }
  });

  app.get("/api/theater/jobs/:id/video", async (req: Request, res: Response) => {
    try {
      const job = await getTheaterJob(routeParam(req.params.id));
      if (!job?.videoPath) return sendError(res, 404, "Theater video was not found.");
      const filePath = await safeExistingPathInsideJob(job.id, job.videoPath);
      res.type("video/mp4").sendFile(filePath);
    } catch (error) {
      sendError(res, 404, error instanceof Error ? error.message : "Theater video was not found.");
    }
  });

  app.get("/api/theater/jobs/:id/image/:index", async (req: Request, res: Response) => {
    try {
      const imageIndex = Number(routeParam(req.params.index));
      assertSafeImageIndex(imageIndex);
      const job = await getTheaterJob(routeParam(req.params.id));
      const image = job?.images.find((item) => item.index === imageIndex);
      if (!job || !image) return sendError(res, 404, "Theater image was not found.");
      const filePath = await safeExistingPathInsideJob(job.id, image.path);
      res.type("image/jpeg").sendFile(filePath);
    } catch (error) {
      sendError(res, 404, error instanceof Error ? error.message : "Theater image was not found.");
    }
  });

  app.post("/api/theater/jobs/from-url", async (req: Request, res: Response) => {
    const apiKey = process.env.OPENAI_API_KEY;
    if (!apiKey) return sendError(res, 503, "OPENAI_API_KEY is not configured on the server.");

    const audioUrl = String(req.body.audioUrl || "").trim();

    try {
      const audioSource = await resolveTheaterAudioSource(audioUrl);
      const job = await createTheaterJob({
        title: cleanTitle(req.body.title),
        prompt: String(req.body.prompt || "").trim(),
        orientation: normalizeOrientation(req.body.orientation),
        imageQuality: normalizeImageQuality(req.body.imageQuality),
        theaterStyle: req.body.theaterStyle,
        sceneCount: req.body.sceneCount,
      });

      res.status(202).json(publicTheaterJob(job));
      void runTheaterJobFromSource(job.id, apiKey, audioSource).catch((error) => failTheaterJob(job.id, error));
    } catch (error) {
      sendError(res, 400, error instanceof Error ? error.message : "Could not create theater job.");
    }
  });

  app.post("/api/theater/jobs/from-upload", (req: Request, res: Response) => {
    theaterUpload.single("audio")(req, res, async (uploadError) => {
      const apiKey = process.env.OPENAI_API_KEY;
      if (!apiKey) return sendError(res, 503, "OPENAI_API_KEY is not configured on the server.");

      if (uploadError) {
        const message =
          uploadError instanceof multer.MulterError && uploadError.code === "LIMIT_FILE_SIZE"
            ? "Audio uploads must be 24MB or smaller."
            : uploadError instanceof Error
              ? uploadError.message
              : "Audio upload failed.";
        return sendError(res, 400, message);
      }

      if (!req.file) return sendError(res, 400, "Choose an audio file to turn into a video.");
      try {
        validateAudioFilename(req.file.originalname);
        const job = await createTheaterJob({
          title: cleanTitle(req.body.title || req.file.originalname),
          prompt: String(req.body.prompt || "").trim(),
          orientation: normalizeOrientation(req.body.orientation),
          imageQuality: normalizeImageQuality(req.body.imageQuality),
          theaterStyle: req.body.theaterStyle,
          sceneCount: req.body.sceneCount,
        });

        res.status(202).json(publicTheaterJob(job));
        void runTheaterJobFromBuffer(job.id, apiKey, req.file).catch((error) => failTheaterJob(job.id, error));
      } catch (error) {
        return sendError(res, 400, error instanceof Error ? error.message : "Could not create theater job.");
      }
    });
  });
}

async function runTheaterJobFromSource(jobId: string, apiKey: string, source: TheaterAudioSource) {
  const audioPath =
    source.kind === "local"
      ? await copyLocalAudio(jobId, source.path)
      : await downloadAudio(jobId, source.url);
  await runTheaterJob(jobId, apiKey, audioPath);
}

async function runTheaterJobFromBuffer(jobId: string, apiKey: string, file: Express.Multer.File) {
  await updateTheaterJob(jobId, { status: "processing", stage: "Saving source audio", progress: 3 });
  const extension = safeAudioExtension(path.extname(file.originalname || "")) || ".mp3";
  const audioPath = path.join(jobDir(jobId), `source-audio${extension}`);
  await fs.writeFile(audioPath, file.buffer);
  await runTheaterJob(jobId, apiKey, audioPath);
}

async function runTheaterJob(jobId: string, apiKey: string, audioPath: string) {
  const openai = new OpenAI({ apiKey });
  const job = await getTheaterJob(jobId);
  if (!job) throw new Error("Theater job was not found.");
  const sceneCount = normalizeTheaterSceneCount(job.sceneCount);

  await updateTheaterJob(jobId, { sourceAudioPath: audioPath, stage: "Reading audio duration", progress: 8 });
  const duration = await ffprobeDuration(audioPath);

  await updateTheaterJob(jobId, { duration, stage: "Transcribing with Whisper timestamps", progress: 14 });
  const transcript = (await openai.audio.transcriptions.create({
    file: createReadStream(audioPath),
    model: "whisper-1",
    response_format: "verbose_json",
    timestamp_granularities: ["word", "segment"],
    prompt: truncate(job.prompt, 900) || undefined,
  } as any)) as WhisperVerboseJson;

  const transcriptPath = path.join(jobDir(jobId), "transcript.json");
  await fs.writeFile(transcriptPath, JSON.stringify(transcript, null, 2));

  const words = normalizeWhisperWords(transcript);
  const cues = words.length ? buildCaptionCues(words) : fallbackCaptionCues(transcript, duration);
  const dimensions = videoDimensionsForOrientation(job.orientation);
  const captionsPath = path.join(jobDir(jobId), "captions.ass");
  await fs.writeFile(captionsPath, buildAssSubtitles(cues, dimensions));

  await updateTheaterJob(jobId, {
    transcriptPath,
    captionsPath,
    stage: `Planning ${sceneCount} story images`,
    progress: 28,
  });

  const scenePlan = await createTheaterScenePlan({
    openai,
    title: job.title,
    seedPrompt: job.prompt,
    transcript,
    duration,
    orientation: job.orientation,
    theaterStyle: normalizeTheaterStyle(job.theaterStyle),
    sceneCount,
  });
  const scenePlanPath = path.join(jobDir(jobId), "scene-plan.json");
  await fs.writeFile(scenePlanPath, JSON.stringify(scenePlan, null, 2));

  const images: TheaterJobImage[] = [];
  let previousImagePath = "";
  for (const scene of scenePlan.scenes) {
    await updateTheaterJob(jobId, {
      scenePlanPath,
      stage: scene.index === 1 ? "Generating opening image" : `Extending scene image ${scene.index} of ${sceneCount}`,
      progress: 32 + Math.round((scene.index / sceneCount) * 38),
      images,
    });
    const imagePath = path.join(imagesDir(jobId), `scene-${String(scene.index).padStart(2, "0")}.jpg`);
    await generateTheaterSceneImage({
      openai,
      prompt: scene.prompt,
      orientation: job.orientation,
      quality: job.imageQuality,
      outputPath: imagePath,
      previousImagePath,
    });
    images.push({ index: scene.index, path: imagePath, prompt: scene.prompt, start: scene.start, end: scene.end });
    previousImagePath = imagePath;
  }

  await updateTheaterJob(jobId, {
    images,
    stage: "Rendering video",
    progress: 70,
  });

  const outputPath = path.join(jobDir(jobId), "theater.mp4");
  await renderTheaterVideo({
    orientation: job.orientation,
    audioPath,
    assPath: captionsPath,
    outputPath,
    tempDir: path.join(jobDir(jobId), "tmp"),
    scenes: scenePlan.scenes.map((scene) => ({
      ...scene,
      imagePath: images.find((image) => image.index === scene.index)?.path,
    })),
    onProgress: async (progress, stage) => {
      await updateTheaterJob(jobId, { progress, stage });
    },
  });

  await updateTheaterJob(jobId, {
    status: "complete",
    stage: "Ready",
    progress: 100,
    videoPath: outputPath,
    error: undefined,
  });
}

export async function generateTheaterSceneImage(input: {
  openai: OpenAI;
  prompt: string;
  orientation: TheaterOrientation;
  quality: TheaterImageQuality;
  outputPath: string;
  previousImagePath?: string;
}) {
  await fs.mkdir(path.dirname(input.outputPath), { recursive: true });
  const model = process.env.OPENAI_THEATER_IMAGE_MODEL || "gpt-image-2";
  const commonInput = {
    model,
    prompt: input.previousImagePath ? imageEditPrompt(input.prompt) : input.prompt,
    size: imageSizeForOrientation(input.orientation),
    quality: input.quality,
    output_format: "jpeg",
    output_compression: 88,
    background: "opaque",
  };
  const response = input.previousImagePath
    ? await input.openai.images.edit({
        ...commonInput,
        image: await toFile(createReadStream(input.previousImagePath), path.basename(input.previousImagePath), {
          type: mimeTypeForImagePath(input.previousImagePath),
        }),
        ...(supportsInputFidelity(model) ? { input_fidelity: "high" } : {}),
      } as any)
    : await input.openai.images.generate(commonInput as any);

  const b64 = response.data?.[0]?.b64_json;
  if (!b64) throw new Error("Image generation did not return image data.");
  await fs.writeFile(input.outputPath, Buffer.from(b64, "base64"));
}

function mimeTypeForImagePath(imagePath: string) {
  const extension = path.extname(imagePath).toLowerCase();
  if (extension === ".png") return "image/png";
  if (extension === ".webp") return "image/webp";
  return "image/jpeg";
}

function supportsInputFidelity(model: string) {
  return model !== "gpt-image-2" && model !== "gpt-image-2-2026-04-21";
}

function imageEditPrompt(prompt: string) {
  return [
    "Use the supplied previous scene image as a continuity reference, not as a near-duplicate template.",
    "Preserve recurring character identity, core environment, art style, color palette, lighting direction, and lens language.",
    "Make this a noticeably different shot for the next story beat: change character movement, pose, blocking, camera angle, camera distance, foreground/background, and prop interaction.",
    "Show stronger motion and progression when the scene calls for it: running, turning, reaching, dodging, colliding, reacting, hiding, revealing, entering, or leaving the frame.",
    "Keep the lower-center caption-safe area clear.",
    prompt,
  ].join("\n\n");
}

async function downloadAudio(jobId: string, audioUrl: string) {
  await updateTheaterJob(jobId, { status: "processing", stage: "Downloading source audio", progress: 3 });
  const response = await fetch(audioUrl);
  if (!response.ok) throw new Error(`Audio download failed with ${response.status}.`);

  const length = Number(response.headers.get("content-length") || 0);
  if (length > MAX_SOURCE_AUDIO_BYTES) throw new Error("Source audio must be 24MB or smaller for timestamped transcription.");

  const contentType = response.headers.get("content-type") || "";
  const urlExtension = safeAudioExtension(path.extname(new URL(audioUrl).pathname));
  const extension = urlExtension || extensionForContentType(contentType) || ".mp3";
  const bytes = Buffer.from(await response.arrayBuffer());
  if (bytes.byteLength > MAX_SOURCE_AUDIO_BYTES) throw new Error("Source audio must be 24MB or smaller for timestamped transcription.");

  const audioPath = path.join(jobDir(jobId), `source-audio${extension}`);
  await fs.writeFile(audioPath, bytes);
  return audioPath;
}

async function copyLocalAudio(jobId: string, sourcePath: string) {
  await updateTheaterJob(jobId, { status: "processing", stage: "Copying saved audio", progress: 3 });
  const extension = safeAudioExtension(path.extname(sourcePath || ""));
  if (!extension) {
    throw new Error("Theater Mode supports saved audio in flac, mp3, mp4, mpeg, mpga, m4a, ogg, wav, or webm format.");
  }
  const sourceStat = await fs.stat(sourcePath);
  if (sourceStat.size > MAX_SOURCE_AUDIO_BYTES) {
    throw new Error("Source audio must be 24MB or smaller for timestamped transcription.");
  }
  const audioPath = path.join(jobDir(jobId), `source-audio${extension}`);
  await fs.copyFile(sourcePath, audioPath);
  return audioPath;
}

async function resolveTheaterAudioSource(audioUrl: string): Promise<TheaterAudioSource> {
  if (isDownloadableAudioUrl(audioUrl)) return { kind: "remote", url: audioUrl };

  const localAudio = await localGenerationAudioPath(audioUrl);
  if (localAudio) return { kind: "local", path: localAudio };

  throw new Error("Choose a saved SceneMaker audio file or provide a valid audioUrl.");
}

async function localGenerationAudioPath(audioUrl: string) {
  const local = parseLocalGenerationAudioUrl(audioUrl);
  if (!local) return null;

  let generation: Awaited<ReturnType<typeof readGeneration>>;
  try {
    generation = await readGeneration(local.id);
  } catch {
    throw new Error("Saved generation audio was not found.");
  }
  if (!generation || generation.audio.fileName !== local.fileName) {
    throw new Error("Saved generation audio was not found.");
  }

  const audioPath = await getGenerationAudioPath(local.id);
  if (!audioPath) throw new Error("Saved generation audio was not found.");
  return audioPath;
}

export function parseLocalGenerationAudioUrl(audioUrl: string) {
  if (!audioUrl.startsWith("/media/generations/")) return null;
  const match = audioUrl.match(/^\/media\/generations\/([^/]+)\/([^/?#]+)(?:[?#].*)?$/);
  if (!match) return null;
  try {
    return {
      id: decodeURIComponent(match[1]),
      fileName: decodeURIComponent(match[2]),
    };
  } catch {
    return null;
  }
}

function isDownloadableAudioUrl(audioUrl: string) {
  return /^https?:\/\//i.test(audioUrl);
}

function sendError(res: Response, status: number, message: string) {
  res.status(status).json({ error: message });
}

function routeParam(value: string | string[] | undefined) {
  return Array.isArray(value) ? value[0] : value || "";
}

function normalizeOrientation(value: unknown): TheaterOrientation {
  return value === "portrait" ? "portrait" : "landscape";
}

function normalizeImageQuality(value: unknown): TheaterImageQuality {
  return value === "high" || value === "low" ? value : "medium";
}

function cleanTitle(value: unknown) {
  return String(value || "Theater Export")
    .replace(/[\r\n\t]+/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 90) || "Theater Export";
}

function validateAudioFilename(fileName: string) {
  const extension = safeAudioExtension(path.extname(fileName || ""));
  if (!extension) throw new Error("Audio must be flac, mp3, mp4, mpeg, mpga, m4a, ogg, wav, or webm.");
}

function safeAudioExtension(extension: string) {
  const normalized = extension.toLowerCase();
  return audioExtensions.has(normalized) ? normalized : "";
}

function extensionForContentType(contentType: string) {
  if (/wav/i.test(contentType)) return ".wav";
  if (/ogg|opus/i.test(contentType)) return ".ogg";
  if (/webm/i.test(contentType)) return ".webm";
  if (/mp4|m4a/i.test(contentType)) return ".m4a";
  if (/flac/i.test(contentType)) return ".flac";
  if (/mpeg|mp3/i.test(contentType)) return ".mp3";
  return "";
}

function truncate(value: string, maxLength: number) {
  return value.length > maxLength ? value.slice(0, maxLength).trim() : value;
}
