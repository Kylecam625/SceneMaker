import fs from "node:fs/promises";
import path from "node:path";
import { randomUUID } from "node:crypto";
import {
  DEFAULT_THEATER_SCENE_COUNT,
  DEFAULT_THEATER_STYLE,
  MAX_THEATER_SCENE_COUNT,
  normalizeTheaterSceneCount,
  normalizeTheaterStyle,
  type TheaterSceneCount,
  type TheaterStyleId,
} from "../shared/theaterSpec.js";

export { DEFAULT_THEATER_SCENE_COUNT, DEFAULT_THEATER_STYLE };

export type TheaterOrientation = "landscape" | "portrait";
export type TheaterImageQuality = "low" | "medium" | "high";
export type TheaterJobStatus = "queued" | "processing" | "complete" | "failed";

export type TheaterJobImage = {
  index: number;
  path: string;
  prompt: string;
  start: number;
  end: number;
};

export type TheaterJob = {
  id: string;
  title: string;
  prompt: string;
  createdAt: string;
  updatedAt: string;
  status: TheaterJobStatus;
  stage: string;
  progress: number;
  orientation: TheaterOrientation;
  imageQuality: TheaterImageQuality;
  theaterStyle?: TheaterStyleId;
  sceneCount?: TheaterSceneCount;
  duration?: number;
  sourceAudioPath?: string;
  videoPath?: string;
  transcriptPath?: string;
  scenePlanPath?: string;
  captionsPath?: string;
  images: TheaterJobImage[];
  error?: string;
};

export type TheaterJobPublic = Omit<
  TheaterJob,
  "sourceAudioPath" | "videoPath" | "transcriptPath" | "scenePlanPath" | "captionsPath" | "images" | "theaterStyle" | "sceneCount"
> & {
  theaterStyle: TheaterStyleId;
  sceneCount: TheaterSceneCount;
  videoUrl?: string;
  imageUrls: string[];
  images: Array<Omit<TheaterJobImage, "path"> & { url: string }>;
};

export type CreateTheaterJobInput = {
  title: string;
  prompt?: string;
  orientation: TheaterOrientation;
  imageQuality: TheaterImageQuality;
  theaterStyle?: unknown;
  sceneCount?: unknown;
};

const DEFAULT_ROOT = path.resolve(process.cwd(), "data/theater");

export function theaterRoot() {
  return process.env.THEATER_DATA_DIR ? path.resolve(process.cwd(), process.env.THEATER_DATA_DIR) : DEFAULT_ROOT;
}

export function jobDir(jobId: string) {
  assertSafeJobId(jobId);
  return path.join(theaterRoot(), jobId);
}

export function imagesDir(jobId: string) {
  return path.join(jobDir(jobId), "images");
}

export function jobsIndexPath() {
  return path.join(theaterRoot(), "jobs.json");
}

export function jobJsonPath(jobId: string) {
  return path.join(jobDir(jobId), "job.json");
}

export async function ensureTheaterStorage() {
  await fs.mkdir(theaterRoot(), { recursive: true });
}

export async function createTheaterJob(input: CreateTheaterJobInput): Promise<TheaterJob> {
  await ensureTheaterStorage();
  const id = randomUUID();
  const now = new Date().toISOString();
  const job: TheaterJob = {
    id,
    title: cleanTitle(input.title),
    prompt: String(input.prompt || "").trim(),
    createdAt: now,
    updatedAt: now,
    status: "queued",
    stage: "Queued",
    progress: 0,
    orientation: input.orientation,
    imageQuality: input.imageQuality,
    theaterStyle: normalizeTheaterStyle(input.theaterStyle),
    sceneCount: normalizeTheaterSceneCount(input.sceneCount),
    images: [],
  };

  await fs.mkdir(imagesDir(id), { recursive: true });
  await writeJob(job);
  return job;
}

export async function listTheaterJobs(): Promise<TheaterJob[]> {
  await ensureTheaterStorage();
  try {
    const raw = await fs.readFile(jobsIndexPath(), "utf8");
    const parsed = JSON.parse(raw) as TheaterJob[];
    return Array.isArray(parsed)
      ? parsed
          .filter((job) => job && typeof job.id === "string")
          .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
      : [];
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") return [];
    throw error;
  }
}

export async function getTheaterJob(jobId: string): Promise<TheaterJob | null> {
  assertSafeJobId(jobId);
  try {
    const raw = await fs.readFile(jobJsonPath(jobId), "utf8");
    return JSON.parse(raw) as TheaterJob;
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== "ENOENT") throw error;
  }

  const jobs = await listTheaterJobs();
  return jobs.find((job) => job.id === jobId) || null;
}

export async function updateTheaterJob(jobId: string, patch: Partial<TheaterJob>): Promise<TheaterJob> {
  assertSafeJobId(jobId);
  const current = await getTheaterJob(jobId);
  if (!current) throw new Error(`Theater job ${jobId} was not found.`);

  const next: TheaterJob = {
    ...current,
    ...patch,
    id: current.id,
    createdAt: current.createdAt,
    updatedAt: new Date().toISOString(),
    progress: clampProgress(patch.progress ?? current.progress),
    images: patch.images ?? current.images,
  };

  await writeJob(next);
  return next;
}

export async function failTheaterJob(jobId: string, error: unknown) {
  const message = error instanceof Error ? error.message : "Theater export failed.";
  return updateTheaterJob(jobId, {
    status: "failed",
    stage: "Failed",
    progress: 100,
    error: message,
  });
}

export function publicTheaterJob(job: TheaterJob): TheaterJobPublic {
  return {
    id: job.id,
    title: job.title,
    prompt: job.prompt,
    createdAt: job.createdAt,
    updatedAt: job.updatedAt,
    status: job.status,
    stage: job.stage,
    progress: job.progress,
    orientation: job.orientation,
    imageQuality: job.imageQuality,
    theaterStyle: normalizeTheaterStyle(job.theaterStyle),
    sceneCount: normalizeTheaterSceneCount(job.sceneCount),
    duration: job.duration,
    error: job.error,
    videoUrl: job.videoPath ? `/api/theater/jobs/${job.id}/video` : undefined,
    imageUrls: job.images.map((image) => `/api/theater/jobs/${job.id}/image/${image.index}`),
    images: job.images.map((image) => ({
      index: image.index,
      prompt: image.prompt,
      start: image.start,
      end: image.end,
      url: `/api/theater/jobs/${job.id}/image/${image.index}`,
    })),
  };
}

export function assertSafeJobId(jobId: string) {
  if (!/^[a-f0-9-]{32,40}$/i.test(jobId)) {
    throw new Error("Invalid theater job id.");
  }
}

export function assertSafeImageIndex(index: number) {
  if (!Number.isInteger(index) || index < 1 || index > MAX_THEATER_SCENE_COUNT) {
    throw new Error("Invalid theater image index.");
  }
}

export async function safeExistingPathInsideJob(jobId: string, filePath: string) {
  assertSafeJobId(jobId);
  const root = jobDir(jobId);
  const resolved = path.resolve(filePath);
  const relative = path.relative(root, resolved);
  if (relative.startsWith("..") || path.isAbsolute(relative)) {
    throw new Error("Theater asset path is outside the job folder.");
  }
  await fs.access(resolved);
  return resolved;
}

async function writeJob(job: TheaterJob) {
  await ensureTheaterStorage();
  await fs.mkdir(jobDir(job.id), { recursive: true });

  const jobs = await listTheaterJobs();
  const nextJobs = [job, ...jobs.filter((item) => item.id !== job.id)].sort((a, b) => b.createdAt.localeCompare(a.createdAt));

  await fs.writeFile(jobsIndexPath(), JSON.stringify(nextJobs, null, 2));
  await fs.writeFile(jobJsonPath(job.id), JSON.stringify(job, null, 2));
}

function clampProgress(value: number) {
  if (!Number.isFinite(value)) return 0;
  return Math.max(0, Math.min(100, Math.round(value)));
}

function cleanTitle(value: string) {
  return String(value || "Theater Export")
    .replace(/[\r\n\t]+/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 90) || "Theater Export";
}
