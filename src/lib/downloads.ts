import type { Generation } from "../types";

function extensionFromFileName(fileName: string | undefined) {
  const match = fileName?.match(/\.([a-z0-9]+)$/i);
  return match ? match[1].toLowerCase() : "mp3";
}

export function generationDownloadHref(generation: Generation) {
  return generation.audio.downloadUrl || generation.audio.url;
}

export function generationDownloadName(generation: Generation) {
  const extension = extensionFromFileName(generation.audio.fileName || generation.audio.file_name || generation.audio.url);
  return `scenemaker-${generation.id}.${extension}`;
}
