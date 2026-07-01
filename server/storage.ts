import { randomBytes } from "node:crypto";
import { mkdir, readFile, rm, stat, writeFile } from "node:fs/promises";
import path from "node:path";

import type { NormalizedSeedAudioInput, SeedAudioGenerateBody } from "./seedAudio.js";

type GenerationSettings = Required<Pick<SeedAudioGenerateBody, "prompt">> &
  Omit<SeedAudioGenerateBody, "prompt"> & {
    voice: string;
    referenceMode: "none" | "audio" | "image";
    audioUrls: string[];
    imageUrl: string;
    outputFormat: "wav" | "mp3" | "pcm" | "ogg_opus";
    sampleRate: number;
    speed: number;
    volume: number;
    pitch: number;
  };

export type StoredAudio = {
  url: string;
  downloadUrl: string;
  fileName: string;
  file_name: string;
  fileSize: number;
  file_size: number;
  contentType: string;
  content_type: string;
  sampleRate?: number | null;
  sample_rate?: number | null;
  bitrate?: string | number | null;
  channels?: number | null;
};

export type StoredGeneration = {
  id: string;
  title: string;
  createdAt: string;
  prompt: string;
  settings: GenerationSettings;
  audio: StoredAudio;
  requestId?: string;
  logs: string[];
};

export type SaveGenerationAudioMeta = {
  title: string;
  prompt: string;
  settings: GenerationSettings;
  request: NormalizedSeedAudioInput;
  requestId?: string;
  logs?: string[];
  audioMetadata?: {
    sample_rate?: number | null;
    bitrate?: string | number | null;
    channels?: number | null;
    content_type?: string | null;
    file_name?: string | null;
    file_size?: number | null;
  };
};

export type StoredReference = {
  id: string;
  kind: "audio" | "image";
  originalName: string;
  contentType: string;
  fileName: string;
  fileSize: number;
  createdAt: string;
  remoteUrl: string;
};

export type SaveReferenceFileInput = {
  kind: "audio" | "image";
  originalName: string;
  contentType: string;
  buffer: Buffer | Uint8Array;
  remoteUrl: string;
};

function dataRoot() {
  return path.resolve(process.env.SCENEMAKER_DATA_DIR || "./data");
}

function generationsRoot() {
  return path.join(dataRoot(), "generations");
}

function referencesRoot() {
  return path.join(dataRoot(), "references");
}

function generationIndexPath() {
  return path.join(generationsRoot(), "index.json");
}

function safeId(id: string) {
  if (!/^(gen|ref)_[a-z0-9_-]+$/i.test(id)) {
    throw new Error("Invalid local storage id.");
  }
  return id;
}

function contentTypeExtension(contentType: string) {
  const normalized = contentType.split(";")[0]?.trim().toLowerCase();
  if (normalized === "audio/mpeg" || normalized === "audio/mp3") return "mp3";
  if (normalized === "audio/wav" || normalized === "audio/wave" || normalized === "audio/x-wav") return "wav";
  if (normalized === "audio/ogg" || normalized === "audio/opus" || normalized === "application/ogg") return "ogg";
  if (normalized === "audio/pcm") return "pcm";
  return "";
}

function extensionFromOutputFormat(outputFormat: string) {
  return outputFormat === "ogg_opus" ? "ogg" : outputFormat;
}

function extensionFromName(fileName: string) {
  const extension = path.extname(fileName).replace(/^\./, "").toLowerCase();
  return /^[a-z0-9]+$/.test(extension) ? extension : "";
}

function audioContentType(outputFormat: string) {
  if (outputFormat === "mp3") return "audio/mpeg";
  if (outputFormat === "wav") return "audio/wav";
  if (outputFormat === "ogg_opus") return "audio/ogg";
  if (outputFormat === "pcm") return "audio/pcm";
  return "application/octet-stream";
}

function referenceExtension(contentType: string, originalName: string) {
  return contentTypeExtension(contentType) || extensionFromName(originalName) || (contentType.startsWith("image/") ? contentType.slice(6) : "bin");
}

export async function ensureDataDirs() {
  await mkdir(generationsRoot(), { recursive: true });
  await mkdir(referencesRoot(), { recursive: true });
  try {
    await stat(generationIndexPath());
  } catch {
    await writeGenerationIndex([]);
  }
}

export function createGenerationId() {
  return `gen_${Date.now().toString(36)}_${randomBytes(4).toString("hex")}`;
}

function createReferenceId() {
  return `ref_${Date.now().toString(36)}_${randomBytes(4).toString("hex")}`;
}

export async function readGenerationIndex(): Promise<StoredGeneration[]> {
  await ensureDataDirs();
  try {
    const raw = await readFile(generationIndexPath(), "utf8");
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as StoredGeneration[]) : [];
  } catch {
    return [];
  }
}

export async function writeGenerationIndex(generations: StoredGeneration[]) {
  await mkdir(generationsRoot(), { recursive: true });
  await writeFile(generationIndexPath(), `${JSON.stringify(generations, null, 2)}\n`);
}

export async function listGenerations() {
  return readGenerationIndex();
}

export async function readGeneration(id: string) {
  safeId(id);
  const metaPath = path.join(generationsRoot(), id, "meta.json");
  try {
    return JSON.parse(await readFile(metaPath, "utf8")) as StoredGeneration;
  } catch {
    return null;
  }
}

export async function getGenerationAudioPath(id: string) {
  const generation = await readGeneration(id);
  if (!generation) return null;
  return path.join(generationsRoot(), safeId(id), generation.audio.fileName);
}

export async function saveGenerationAudioFromUrl(remoteUrl: string, meta: SaveGenerationAudioMeta): Promise<StoredGeneration> {
  await ensureDataDirs();

  const response = await fetch(remoteUrl);
  if (!response.ok) {
    throw new Error(`Failed to download generated audio (${response.status}).`);
  }

  const audioBytes = Buffer.from(await response.arrayBuffer());
  const contentType =
    response.headers.get("content-type")?.split(";")[0]?.trim() ||
    meta.audioMetadata?.content_type ||
    audioContentType(meta.settings.outputFormat);
  const extension =
    contentTypeExtension(contentType) ||
    extensionFromName(meta.audioMetadata?.file_name || remoteUrl) ||
    extensionFromOutputFormat(meta.settings.outputFormat);
  const fileName = `audio.${extension}`;
  const id = createGenerationId();
  const generationDir = path.join(generationsRoot(), id);
  await mkdir(generationDir, { recursive: true });
  await writeFile(path.join(generationDir, fileName), audioBytes);

  const audio: StoredAudio = {
    url: `/media/generations/${id}/${fileName}`,
    downloadUrl: `/api/generations/${id}/download`,
    fileName,
    file_name: fileName,
    fileSize: audioBytes.byteLength,
    file_size: audioBytes.byteLength,
    contentType,
    content_type: contentType,
    sampleRate: meta.audioMetadata?.sample_rate ?? meta.settings.sampleRate ?? null,
    sample_rate: meta.audioMetadata?.sample_rate ?? meta.settings.sampleRate ?? null,
    bitrate: meta.audioMetadata?.bitrate ?? null,
    channels: meta.audioMetadata?.channels ?? null,
  };

  const generation: StoredGeneration = {
    id,
    title: meta.title,
    createdAt: new Date().toISOString(),
    prompt: meta.prompt,
    settings: meta.settings,
    audio,
    ...(meta.requestId ? { requestId: meta.requestId } : {}),
    logs: meta.logs || [],
  };

  await writeFile(path.join(generationDir, "audio-source-url.txt"), `${remoteUrl}\n`);
  await writeFile(path.join(generationDir, "prompt.txt"), meta.prompt);
  await writeFile(path.join(generationDir, "request.json"), `${JSON.stringify(meta.request, null, 2)}\n`);
  await writeFile(path.join(generationDir, "logs.json"), `${JSON.stringify(generation.logs, null, 2)}\n`);
  await writeFile(path.join(generationDir, "meta.json"), `${JSON.stringify(generation, null, 2)}\n`);

  const index = await readGenerationIndex();
  await writeGenerationIndex([generation, ...index.filter((entry) => entry.id !== generation.id)]);

  return generation;
}

export async function deleteGeneration(id: string) {
  safeId(id);
  const generationDir = path.join(generationsRoot(), id);
  const index = await readGenerationIndex();
  const nextIndex = index.filter((entry) => entry.id !== id);
  const existedInIndex = nextIndex.length !== index.length;
  let existedOnDisk = false;

  try {
    await rm(generationDir, { recursive: true, force: false });
    existedOnDisk = true;
  } catch {
    existedOnDisk = false;
  }

  if (existedInIndex) {
    await writeGenerationIndex(nextIndex);
  }

  return existedInIndex || existedOnDisk;
}

export async function saveReferenceFile(input: SaveReferenceFileInput): Promise<StoredReference> {
  await ensureDataDirs();

  const id = createReferenceId();
  const extension = referenceExtension(input.contentType, input.originalName);
  const fileName = `original.${extension}`;
  const referenceDir = path.join(referencesRoot(), id);
  const bytes = Buffer.from(input.buffer);
  await mkdir(referenceDir, { recursive: true });
  await writeFile(path.join(referenceDir, fileName), bytes);

  const reference: StoredReference = {
    id,
    kind: input.kind,
    originalName: input.originalName,
    contentType: input.contentType,
    fileName,
    fileSize: bytes.byteLength,
    createdAt: new Date().toISOString(),
    remoteUrl: input.remoteUrl,
  };
  await writeFile(path.join(referenceDir, "meta.json"), `${JSON.stringify(reference, null, 2)}\n`);

  return reference;
}
