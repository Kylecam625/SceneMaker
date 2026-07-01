import type { Express, Request, Response } from "express";
import { fal } from "@fal-ai/client";
import multer from "multer";
import path from "node:path";
import { File } from "node:buffer";
import OpenAI from "openai";
import { SEED_AUDIO_MODEL_ID, seedAudioResearch } from "./research.js";
import { normalizeSeedAudioInput, type SeedAudioGenerateBody } from "./seedAudio.js";
import {
  deleteGeneration,
  ensureDataDirs,
  getGenerationAudioPath,
  listGenerations,
  readGeneration,
  saveGenerationAudioFromUrl,
  saveReferenceFile,
} from "./storage.js";
import type { OutputFormat, ReferenceMode, SampleRate } from "../shared/seedAudioSpec.js";
import { validateSeedAudioDraft } from "./seedAudioValidation.js";
import { createChatResponse, type ChatRequest, type ChatResponse } from "./chat.js";
import { attachTheaterRoutes } from "./theater.js";

type PromptCoachBody = {
  message?: string;
  currentPrompt?: string;
  settings?: SeedAudioGenerateBody;
  history?: Array<{ role: "user" | "assistant"; content: string }>;
};
const serviceTiers = new Set(["auto", "default", "flex", "scale", "priority"]);
const upload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: 10 * 1024 * 1024,
    files: 1,
  },
});
const audioUploadExtensions = new Set([".wav", ".mp3", ".pcm", ".ogg", ".opus"]);
const audioUploadMimeTypes = new Set([
  "audio/wav",
  "audio/wave",
  "audio/x-wav",
  "audio/mpeg",
  "audio/mp3",
  "audio/pcm",
  "audio/ogg",
  "audio/opus",
  "application/ogg",
  "application/octet-stream",
]);
const imageUploadExtensions = new Set([".jpg", ".jpeg", ".png", ".webp"]);
const imageUploadMimeTypes = new Set(["image/jpeg", "image/png", "image/webp"]);

function openAiModel() {
  return process.env.OPENAI_MODEL || "gpt-5.5";
}

function openAiServiceTier() {
  const requested = process.env.OPENAI_SERVICE_TIER;
  return requested && serviceTiers.has(requested) ? requested : undefined;
}

function openAiMode() {
  return process.env.OPENAI_MODE || "instant";
}

function providerStatus() {
  return {
    falConfigured: Boolean(process.env.FAL_KEY || process.env.FAL_API_KEY),
    openAiConfigured: Boolean(process.env.OPENAI_API_KEY),
    modelId: SEED_AUDIO_MODEL_ID,
    openAiModel: openAiModel(),
    openAiServiceTier: openAiServiceTier(),
    openAiMode: openAiMode(),
  };
}

async function localDataDirReady() {
  try {
    await ensureDataDirs();
    return true;
  } catch {
    return false;
  }
}

function sendError(res: Response, status: number, message: string, details?: unknown) {
  res.status(status).json({ error: message, details });
}

function uploadKind(value: unknown): "audio" | "image" | null {
  return value === "audio" || value === "image" ? value : null;
}

function validateReferenceUpload(file: Express.Multer.File, kind: "audio" | "image") {
  const extension = path.extname(file.originalname || "").toLowerCase();
  const contentType = (file.mimetype || "application/octet-stream").toLowerCase();
  const allowedExtensions = kind === "audio" ? audioUploadExtensions : imageUploadExtensions;
  const allowedMimeTypes = kind === "audio" ? audioUploadMimeTypes : imageUploadMimeTypes;

  if (!allowedExtensions.has(extension) && !allowedMimeTypes.has(contentType)) {
    throw new Error(
      kind === "audio"
        ? "Audio references must be wav, mp3, pcm, ogg, or opus files."
        : "Image references must be jpeg, png, or webp files.",
    );
  }
}

function routeParam(value: string | string[] | undefined) {
  return Array.isArray(value) ? value[0] : value || "";
}

function titleFromPrompt(prompt: string) {
  const firstLine = prompt.split(/\r?\n/).find((line) => line.trim()) || "Seed Audio generation";
  return firstLine
    .replace(/^(create|generate|make|write)\s+/i, "")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 80);
}

function generationSettingsFromRequest(body: SeedAudioGenerateBody, input: ReturnType<typeof normalizeSeedAudioInput>) {
  const referenceMode: ReferenceMode =
    body.referenceMode === "audio" || body.referenceMode === "image" || body.referenceMode === "none"
      ? body.referenceMode
      : "none";

  return {
    prompt: String(body.prompt || "").trim(),
    voice: String(body.voice || "").trim(),
    referenceMode,
    audioUrls: (body.audioUrls || []).map((url) => String(url || "")),
    imageUrl: String(body.imageUrl || ""),
    outputFormat: input.output_format as OutputFormat,
    sampleRate: input.sample_rate as SampleRate,
    speed: input.speed,
    volume: input.volume,
    pitch: input.pitch,
  };
}

function defaultDirectorSettings(settings?: SeedAudioGenerateBody) {
  return {
    voice: settings?.voice ? String(settings.voice) : null,
    output_format: settings?.outputFormat || "mp3",
    sample_rate: Number(settings?.sampleRate) || 24000,
    speed: Number(settings?.speed) || 1,
    volume: Number(settings?.volume) || 1,
    pitch: Number(settings?.pitch) || 0,
  };
}

function chatToDirectorOutput(chat: ChatResponse, settings?: SeedAudioGenerateBody) {
  return {
    ready: Boolean(chat.draft),
    reply: chat.reply,
    title: chat.draft?.title || "",
    seed_prompt: chat.draft?.seed_prompt || "",
    settings: chat.draft?.settings || defaultDirectorSettings(settings),
  };
}

export function attachApiRoutes(app: Express) {
  attachTheaterRoutes(app);

  app.get("/api/config", async (_req: Request, res: Response) => {
    res.json({
      ...providerStatus(),
      dataDirReady: await localDataDirReady(),
      research: seedAudioResearch,
    });
  });

  app.get("/media/generations/:id/:fileName", async (req: Request, res: Response) => {
    const id = routeParam(req.params.id);
    const fileName = routeParam(req.params.fileName);
    const generation = await readGeneration(id);
    if (!generation || fileName !== generation.audio.fileName) {
      return sendError(res, 404, "Generation audio was not found.");
    }

    const audioPath = await getGenerationAudioPath(generation.id);
    if (!audioPath) {
      return sendError(res, 404, "Generation audio was not found.");
    }

    res.type(generation.audio.contentType);
    res.sendFile(audioPath);
  });

  app.get("/api/generations", async (_req: Request, res: Response) => {
    res.json({ generations: await listGenerations() });
  });

  app.get("/api/generations/:id", async (req: Request, res: Response) => {
    const generation = await readGeneration(routeParam(req.params.id));
    if (!generation) {
      return sendError(res, 404, "Generation was not found.");
    }
    res.json({ generation });
  });

  app.post("/api/validate-draft", (req: Request, res: Response) => {
    const seedPrompt = String(req.body?.seed_prompt ?? req.body?.seedPrompt ?? "");
    res.json(validateSeedAudioDraft(seedPrompt, req.body?.settings || {}));
  });

  app.get("/api/generations/:id/download", async (req: Request, res: Response) => {
    const generation = await readGeneration(routeParam(req.params.id));
    const audioPath = generation ? await getGenerationAudioPath(generation.id) : null;
    if (!generation || !audioPath) {
      return sendError(res, 404, "Generation audio was not found.");
    }
    res.download(audioPath, generation.audio.fileName);
  });

  app.delete("/api/generations/:id", async (req: Request, res: Response) => {
    const deleted = await deleteGeneration(routeParam(req.params.id));
    if (!deleted) {
      return sendError(res, 404, "Generation was not found.");
    }
    res.json({ ok: true });
  });

  app.post("/api/upload-reference", (req: Request, res: Response) => {
    upload.single("file")(req, res, async (uploadError) => {
      if (uploadError) {
        const message =
          uploadError instanceof multer.MulterError && uploadError.code === "LIMIT_FILE_SIZE"
            ? "Reference files must be 10MB or smaller."
            : uploadError instanceof Error
              ? uploadError.message
              : "Reference upload failed.";
        return sendError(res, 400, message);
      }

      const falKey = process.env.FAL_KEY || process.env.FAL_API_KEY;
      if (!falKey) {
        return sendError(res, 503, "FAL_KEY is not configured on the server.");
      }

      const kind = uploadKind(req.body.kind);
      if (!kind) {
        return sendError(res, 400, "Upload kind must be audio or image.");
      }
      if (!req.file) {
        return sendError(res, 400, "Choose a reference file to upload.");
      }

      try {
        validateReferenceUpload(req.file, kind);
        fal.config({ credentials: falKey });

        const fileBytes = Uint8Array.from(req.file.buffer);
        const uploadFile = new File([fileBytes], req.file.originalname || `${kind}-reference`, {
          type: req.file.mimetype || "application/octet-stream",
        });
        const url = await fal.storage.upload(uploadFile, { lifecycle: { expiresIn: "30d" } });
        const localReference = await saveReferenceFile({
          kind,
          originalName: req.file.originalname || `${kind}-reference`,
          contentType: req.file.mimetype || "application/octet-stream",
          buffer: req.file.buffer,
          remoteUrl: url,
        });

        res.json({
          url,
          kind,
          fileName: req.file.originalname,
          fileSize: req.file.size,
          contentType: req.file.mimetype,
          localReference,
        });
      } catch (error) {
        return sendError(
          res,
          400,
          error instanceof Error ? error.message : "Reference upload failed.",
        );
      }
    });
  });

  app.post("/api/generate", async (req: Request, res: Response) => {
    const falKey = process.env.FAL_KEY || process.env.FAL_API_KEY;
    if (!falKey) {
      return sendError(res, 503, "FAL_KEY is not configured on the server.");
    }

    let input: ReturnType<typeof normalizeSeedAudioInput>;
    try {
      input = normalizeSeedAudioInput(req.body);
    } catch (error) {
      return sendError(res, 400, error instanceof Error ? error.message : "Invalid request.");
    }

    fal.config({ credentials: falKey });

    const queueLogs: string[] = [];
    try {
      const result = await fal.subscribe(SEED_AUDIO_MODEL_ID, {
        input,
        logs: true,
        onQueueUpdate: (update) => {
          if (update.status === "IN_PROGRESS" && Array.isArray(update.logs)) {
            update.logs
              .map((log) => log.message)
              .filter(Boolean)
              .forEach((message) => queueLogs.push(message));
          }
        },
      });
      const audio = result.data.audio;
      const remoteAudioUrl = audio?.url;
      if (!remoteAudioUrl) {
        throw new Error("Seed Audio did not return an audio URL.");
      }

      const generation = await saveGenerationAudioFromUrl(remoteAudioUrl, {
        title: titleFromPrompt(input.prompt),
        prompt: input.prompt,
        settings: generationSettingsFromRequest(req.body, input),
        request: input,
        requestId: result.requestId,
        logs: queueLogs,
        audioMetadata: audio,
      });

      res.json({
        generation,
        requestId: result.requestId,
        audio: generation.audio,
        input,
        logs: queueLogs,
      });
    } catch (error) {
      return sendError(
        res,
        502,
        error instanceof Error ? error.message : "Seed Audio generation failed.",
      );
    }
  });

  async function handleChatRequest(req: Request, res: Response, legacyDirector = false) {
    const apiKey = process.env.OPENAI_API_KEY;
    if (!apiKey) {
      return sendError(res, 503, "OPENAI_API_KEY is not configured on the server.");
    }

    const body = req.body as ChatRequest & PromptCoachBody;
    const message = String(body.message || "").trim();
    if (!message) {
      return sendError(res, 400, "Message is required.");
    }

    const openai = new OpenAI({ apiKey });
    try {
      const chat = await createChatResponse(
        openai,
        { ...body, message, currentPrompt: body.currentPrompt || body.settings?.prompt },
        {
          model: openAiModel(),
          serviceTier: openAiServiceTier() as "auto" | "default" | "flex" | "scale" | "priority" | undefined,
        },
      );
      res.json(legacyDirector ? chatToDirectorOutput(chat, body.settings) : chat);
    } catch (error) {
      return sendError(
        res,
        502,
        error instanceof Error ? error.message : "SceneMaker chat request failed.",
      );
    }
  }

  app.post("/api/chat", (req: Request, res: Response) => void handleChatRequest(req, res));
  app.post("/api/director", (req: Request, res: Response) => void handleChatRequest(req, res, true));
  app.post("/api/prompt-coach", (req: Request, res: Response) => void handleChatRequest(req, res, true));
}
