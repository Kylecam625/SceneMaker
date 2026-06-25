import type { Generation } from "./types";

export function getTransportControls(isPlaying: boolean) {
  return {
    playDisabled: isPlaying,
    pauseDisabled: !isPlaying,
    statusLabel: isPlaying ? "Playing" : "Ready",
  };
}

export function formatPlaybackTime(value: number) {
  if (!Number.isFinite(value) || value <= 0) return "0:00";

  const totalSeconds = Math.floor(value);
  const hours = Math.floor(totalSeconds / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;

  if (hours > 0) {
    return `${hours}:${String(minutes).padStart(2, "0")}:${String(seconds).padStart(2, "0")}`;
  }

  return `${minutes}:${String(seconds).padStart(2, "0")}`;
}

export function formatRemainingTime(currentTime: number, duration: number) {
  if (!Number.isFinite(duration) || duration <= 0) return "--:--";
  return `-${formatPlaybackTime(Math.max(duration - currentTime, 0))}`;
}

function formatBytes(value?: number | null) {
  if (!value) return "";
  if (value < 1024 * 1024) return `${Math.round(value / 1024)} KB`;
  return `${(value / (1024 * 1024)).toFixed(1)} MB`;
}

function formatBitrate(value?: string | number | null) {
  if (!value) return "";
  const numericValue = typeof value === "number" ? value : Number.parseFloat(value);
  if (!Number.isFinite(numericValue) || numericValue <= 0) return String(value);
  return `${Math.round(numericValue >= 1000 ? numericValue / 1000 : numericValue)} kbps`;
}

export function buildAudioFacts(generation: Generation, duration = 0) {
  const sampleRate = generation.audio.sample_rate || generation.settings.sampleRate;
  return [
    generation.settings.outputFormat.toUpperCase(),
    sampleRate ? `${sampleRate.toLocaleString()} Hz` : "",
    generation.audio.channels ? `${generation.audio.channels} ch` : "",
    formatBitrate(generation.audio.bitrate),
    formatBytes(generation.audio.file_size),
    Number.isFinite(duration) && duration > 0 ? formatPlaybackTime(duration) : "",
  ].filter(Boolean);
}
