import {
  DEFAULT_OUTPUT_FORMAT,
  DEFAULT_SAMPLE_RATE,
  MAX_AUDIO_REFERENCES,
  SEED_AUDIO_DIRECTOR_TARGET_MAX_CHARACTERS,
  SEED_AUDIO_PROMPT_MAX_CHARACTERS,
  SUPPORTED_OUTPUT_FORMAT_SET,
  SUPPORTED_SAMPLE_RATE_SET,
  SUPPORTED_SEED_AUDIO_VOICE_SET,
  type OutputFormat,
  type ReferenceMode,
} from "../shared/seedAudioSpec.js";
import { withEnglishOnlyDirective } from "./seedAudio.js";

type DraftSettings = {
  voice?: unknown;
  referenceMode?: unknown;
  audioUrls?: unknown;
  audio_urls?: unknown;
  imageUrl?: unknown;
  image_url?: unknown;
  outputFormat?: unknown;
  output_format?: unknown;
  sampleRate?: unknown;
  sample_rate?: unknown;
  speed?: unknown;
  volume?: unknown;
  pitch?: unknown;
};

export type SeedAudioDraftValidation = {
  ok: boolean;
  normalizedPrompt: string;
  character_count: number;
  max_characters: number;
  errors: string[];
  warnings: string[];
};

const audioMarkerPattern = /@Audio(\d+)/g;
const imageMarkerPattern = /@Image\d*/i;

function stringValue(value: unknown) {
  return typeof value === "string" ? value.trim() : "";
}

function audioUrlsFromSettings(settings: DraftSettings) {
  const value = settings.audioUrls ?? settings.audio_urls;
  if (!Array.isArray(value)) return [];
  return value.map((url) => stringValue(url)).filter(Boolean);
}

function outputFormatFromSettings(settings: DraftSettings, errors: string[]) {
  const requested = settings.outputFormat ?? settings.output_format;
  if (requested === undefined || requested === null || requested === "") return DEFAULT_OUTPUT_FORMAT;
  if (SUPPORTED_OUTPUT_FORMAT_SET.has(requested as OutputFormat)) return requested as OutputFormat;
  errors.push("Unsupported output format. Use wav, mp3, pcm, or ogg_opus.");
  return DEFAULT_OUTPUT_FORMAT;
}

function sampleRateFromSettings(settings: DraftSettings, errors: string[]) {
  const requested = settings.sampleRate ?? settings.sample_rate;
  if (requested === undefined || requested === null || requested === "") return DEFAULT_SAMPLE_RATE;
  const sampleRate = Number(requested);
  if (SUPPORTED_SAMPLE_RATE_SET.has(sampleRate)) return sampleRate;
  errors.push("Unsupported sample rate. Use 8000, 16000, 24000, 32000, 44100, or 48000.");
  return DEFAULT_SAMPLE_RATE;
}

function validateRange(name: "speed" | "volume" | "pitch", value: unknown, fallback: number, min: number, max: number, errors: string[]) {
  if (value === undefined || value === null || value === "") return fallback;
  const parsed = Number(value);
  if (!Number.isFinite(parsed) || parsed < min || parsed > max) {
    errors.push(`${name} must be between ${min} and ${max}.`);
    return fallback;
  }
  return parsed;
}

function referenceModeFromSettings(settings: DraftSettings, audioUrls: string[], imageUrl: string) {
  const mode = settings.referenceMode;
  if (mode === "audio" || mode === "image" || mode === "none") return mode;
  if (audioUrls.length) return "audio";
  if (imageUrl) return "image";
  return "none";
}

function extractAudioMarkers(prompt: string) {
  return Array.from(prompt.matchAll(audioMarkerPattern), (match) => Number(match[1]));
}

export function validateSeedAudioDraft(seedPrompt: string, settings: DraftSettings = {}): SeedAudioDraftValidation {
  const errors: string[] = [];
  const warnings: string[] = [];
  const rawPrompt = String(seedPrompt || "").trim();
  const normalizedPrompt = rawPrompt ? withEnglishOnlyDirective(rawPrompt) : "";
  const audioUrls = audioUrlsFromSettings(settings);
  const imageUrl = stringValue(settings.imageUrl ?? settings.image_url);
  const referenceMode = referenceModeFromSettings(settings, audioUrls, imageUrl);
  const voice = settings.voice === null ? "" : stringValue(settings.voice);

  if (!rawPrompt) {
    errors.push("Prompt is required.");
  }

  if (normalizedPrompt.length > SEED_AUDIO_PROMPT_MAX_CHARACTERS) {
    errors.push(`Prompt must be ${SEED_AUDIO_PROMPT_MAX_CHARACTERS} characters or fewer after normalization.`);
  } else if (normalizedPrompt.length > SEED_AUDIO_DIRECTOR_TARGET_MAX_CHARACTERS) {
    warnings.push(`Draft is over the preferred ${SEED_AUDIO_DIRECTOR_TARGET_MAX_CHARACTERS.toLocaleString()} character target.`);
  }

  if (voice && !SUPPORTED_SEED_AUDIO_VOICE_SET.has(voice)) {
    errors.push("Unsupported Seed Audio voice preset.");
  }

  outputFormatFromSettings(settings, errors);
  sampleRateFromSettings(settings, errors);
  validateRange("speed", settings.speed, 1, 0.5, 2, errors);
  validateRange("volume", settings.volume, 1, 0.5, 2, errors);
  validateRange("pitch", settings.pitch, 0, -12, 12, errors);

  if (audioUrls.length > MAX_AUDIO_REFERENCES) {
    errors.push(`Seed Audio accepts up to ${MAX_AUDIO_REFERENCES} audio references.`);
  }

  if (audioUrls.length > 0 && imageUrl) {
    errors.push("Use either audio references or an image reference, not both.");
  }

  if (imageMarkerPattern.test(normalizedPrompt)) {
    errors.push("Image references use the uploaded image setting; there is no @Image syntax.");
  }

  const audioMarkers = extractAudioMarkers(normalizedPrompt);
  if (audioMarkers.length && referenceMode !== "audio") {
    errors.push("@Audio markers require audio reference mode.");
  }

  for (const marker of audioMarkers) {
    if (marker < 1 || marker > MAX_AUDIO_REFERENCES) {
      errors.push("Only @Audio1, @Audio2, and @Audio3 are supported.");
      continue;
    }
    if (marker > audioUrls.length) {
      errors.push(`@Audio${marker} requires at least ${marker} audio references.`);
    }
  }

  return {
    ok: errors.length === 0,
    normalizedPrompt,
    character_count: normalizedPrompt.length,
    max_characters: SEED_AUDIO_PROMPT_MAX_CHARACTERS,
    errors: Array.from(new Set(errors)),
    warnings: Array.from(new Set(warnings)),
  };
}
