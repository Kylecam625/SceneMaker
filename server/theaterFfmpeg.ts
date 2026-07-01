import { spawn } from "node:child_process";
import fs from "node:fs/promises";
import path from "node:path";
import { createRequire } from "node:module";
import type { TheaterOrientation } from "./theaterStore.js";
import type { TheaterScene } from "./theaterPlanner.js";
import { MAX_THEATER_SCENE_COUNT, MIN_THEATER_SCENE_COUNT } from "../shared/theaterSpec.js";

const require = createRequire(import.meta.url);
const ffmpegStaticPath = require("ffmpeg-static") as string | null;
const ffprobeStatic = require("ffprobe-static") as { path?: string } | string | null;

const ffmpegPath = ffmpegStaticPath || "ffmpeg";
const ffprobePath = typeof ffprobeStatic === "string" ? ffprobeStatic : ffprobeStatic?.path || "ffprobe";

export type TheaterRenderInput = {
  orientation: TheaterOrientation;
  audioPath: string;
  assPath: string;
  scenes: Array<TheaterScene & { imagePath?: string }>;
  outputPath: string;
  tempDir: string;
  onProgress?: (progress: number, stage: string) => void | Promise<void>;
};

export function videoDimensionsForOrientation(orientation: TheaterOrientation) {
  return orientation === "portrait" ? { width: 1080, height: 1920 } : { width: 1920, height: 1080 };
}

export async function ffprobeDuration(filePath: string): Promise<number> {
  const output = await runProcess(ffprobePath, [
    "-v",
    "error",
    "-show_entries",
    "format=duration",
    "-of",
    "default=noprint_wrappers=1:nokey=1",
    filePath,
  ]);

  const parsed = Number(output.stdout.trim());
  if (!Number.isFinite(parsed) || parsed <= 0) throw new Error("Could not read audio duration with ffprobe.");
  return parsed;
}

export async function renderTheaterVideo(input: TheaterRenderInput) {
  await fs.mkdir(input.tempDir, { recursive: true });
  await fs.mkdir(path.dirname(input.outputPath), { recursive: true });

  const dimensions = videoDimensionsForOrientation(input.orientation);
  const frameRate = 30;
  const fadeDuration = 0.6;
  const sortedScenes = [...input.scenes].sort((a, b) => a.index - b.index);
  if (sortedScenes.length < MIN_THEATER_SCENE_COUNT || sortedScenes.length > MAX_THEATER_SCENE_COUNT) {
    throw new Error(`Theater export needs between ${MIN_THEATER_SCENE_COUNT} and ${MAX_THEATER_SCENE_COUNT} image scenes.`);
  }
  const renderDuration = Math.max(...sortedScenes.map((scene) => scene.end), 1);

  const clipPaths: string[] = [];
  const clipDurations: number[] = [];
  for (const scene of sortedScenes) {
    if (!scene.imagePath) throw new Error(`Scene ${scene.index} has no generated image.`);
    const baseDuration = Math.max(1.4, scene.end - scene.start);
    const duration = baseDuration + (scene.index < sortedScenes.length ? fadeDuration : 0);
    const clipPath = path.join(input.tempDir, `clip-${String(scene.index).padStart(2, "0")}.mp4`);
    await input.onProgress?.(72 + Math.round((scene.index / sortedScenes.length) * 12), `Animating image ${scene.index} of ${sortedScenes.length}`);
    await renderStillClip({
      imagePath: scene.imagePath,
      outputPath: clipPath,
      width: dimensions.width,
      height: dimensions.height,
      duration,
      frameRate,
    });
    clipPaths.push(clipPath);
    clipDurations.push(duration);
  }

  const visualPath = path.join(input.tempDir, "visual-track.mp4");
  await input.onProgress?.(84, "Blending images together");
  await mergeClips(clipPaths, clipDurations, fadeDuration, visualPath);

  await input.onProgress?.(90, "Burning glowing captions and mixing audio");
  await burnCaptionsAndAudio({
    visualPath,
    audioPath: input.audioPath,
    assPath: input.assPath,
    outputPath: input.outputPath,
    width: dimensions.width,
    height: dimensions.height,
    duration: renderDuration,
    onProgress: async (progress) => {
      await input.onProgress?.(90 + Math.round(progress * 9), "Finalizing video export");
    },
  });
}

async function renderStillClip(input: {
  imagePath: string;
  outputPath: string;
  width: number;
  height: number;
  duration: number;
  frameRate: number;
}) {
  const frames = Math.max(1, Math.round(input.duration * input.frameRate));
  const scaleCrop = `scale=${input.width}:${input.height}:force_original_aspect_ratio=increase,crop=${input.width}:${input.height}`;
  const zoompan = `zoompan=z='min(max(zoom,pzoom)+0.0007,1.075)':d=${frames}:x='iw/2-(iw/zoom/2)':y='ih/2-(ih/zoom/2)':s=${input.width}x${input.height}:fps=${input.frameRate}`;
  const vf = `${scaleCrop},${zoompan},format=yuv420p`;

  await runProcess(ffmpegPath, [
    "-y",
    "-loop",
    "1",
    "-framerate",
    String(input.frameRate),
    "-i",
    input.imagePath,
    "-vf",
    vf,
    "-frames:v",
    String(frames),
    "-an",
    "-c:v",
    "libx264",
    "-preset",
    "veryfast",
    "-crf",
    "18",
    "-pix_fmt",
    "yuv420p",
    input.outputPath,
  ]);
}

async function mergeClips(clipPaths: string[], durations: number[], fadeDuration: number, outputPath: string) {
  if (clipPaths.length === 1) {
    await runProcess(ffmpegPath, ["-y", "-i", clipPaths[0], "-c", "copy", outputPath]);
    return;
  }

  const args = ["-y"];
  for (const clipPath of clipPaths) args.push("-i", clipPath);

  const filterParts: string[] = [];
  let previousLabel = "[0:v]";
  let elapsed = durations[0];
  for (let index = 1; index < clipPaths.length; index += 1) {
    const outputLabel = index === clipPaths.length - 1 ? "[vout]" : `[v${index}]`;
    const offset = Math.max(0, elapsed - fadeDuration);
    filterParts.push(`${previousLabel}[${index}:v]xfade=transition=fade:duration=${fadeDuration}:offset=${offset.toFixed(3)}${outputLabel}`);
    previousLabel = outputLabel;
    elapsed += durations[index] - fadeDuration;
  }

  args.push(
    "-filter_complex",
    filterParts.join(";"),
    "-map",
    "[vout]",
    "-c:v",
    "libx264",
    "-preset",
    "veryfast",
    "-crf",
    "18",
    "-pix_fmt",
    "yuv420p",
    outputPath,
  );

  await runProcess(ffmpegPath, args);
}

async function burnCaptionsAndAudio(input: {
  visualPath: string;
  audioPath: string;
  assPath: string;
  outputPath: string;
  width: number;
  height: number;
  duration: number;
  onProgress?: (progress: number) => void | Promise<void>;
}) {
  const subtitleFilter = `subtitles='${escapeFilterPath(input.assPath)}':original_size=${input.width}x${input.height}`;
  await runProcess(
    ffmpegPath,
    [
      "-y",
      "-i",
      input.visualPath,
      "-i",
      input.audioPath,
      "-vf",
      subtitleFilter,
      "-map",
      "0:v:0",
      "-map",
      "1:a:0",
      "-c:v",
      "libx264",
      "-preset",
      "medium",
      "-crf",
      "18",
      "-pix_fmt",
      "yuv420p",
      "-c:a",
      "aac",
      "-b:a",
      "192k",
      "-shortest",
      "-movflags",
      "+faststart",
      "-progress",
      "pipe:1",
      "-nostats",
      input.outputPath,
    ],
    {
      onStdout: async (chunk) => {
        const outTime = parseProgressTime(chunk);
        if (outTime !== null) await input.onProgress?.(Math.max(0, Math.min(1, outTime / input.duration)));
      },
    },
  );
}

function escapeFilterPath(filePath: string) {
  return path
    .resolve(filePath)
    .replace(/\\/g, "/")
    .replace(/:/g, "\\:")
    .replace(/'/g, "\\'")
    .replace(/,/g, "\\,");
}

function parseProgressTime(chunk: string) {
  const match = chunk.match(/out_time_ms=(\d+)/) || chunk.match(/out_time_us=(\d+)/);
  if (!match) return null;
  const microseconds = Number(match[1]);
  if (!Number.isFinite(microseconds)) return null;
  return microseconds / 1_000_000;
}

function runProcess(
  command: string,
  args: string[],
  options: { onStdout?: (chunk: string) => void | Promise<void> } = {},
): Promise<{ stdout: string; stderr: string }> {
  return new Promise((resolve, reject) => {
    const child = spawn(command, args, { stdio: ["ignore", "pipe", "pipe"] });
    let stdout = "";
    let stderr = "";

    child.stdout.setEncoding("utf8");
    child.stderr.setEncoding("utf8");
    child.stdout.on("data", (chunk: string) => {
      stdout += chunk;
      void options.onStdout?.(chunk);
    });
    child.stderr.on("data", (chunk: string) => {
      stderr += chunk;
    });
    child.on("error", reject);
    child.on("close", (code) => {
      if (code === 0) {
        resolve({ stdout, stderr });
      } else {
        reject(new Error(`${path.basename(command)} failed with exit code ${code}. ${stderr.slice(-1800)}`));
      }
    });
  });
}
