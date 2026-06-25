import {
  DEFAULT_OUTPUT_FORMAT,
  DEFAULT_SAMPLE_RATE,
  ENGLISH_ONLY_DIRECTIVE,
  MAX_AUDIO_REFERENCES,
  SEED_AUDIO_PROMPT_MAX_CHARACTERS,
  SUPPORTED_OUTPUT_FORMAT_SET,
  SUPPORTED_SAMPLE_RATE_SET,
  SUPPORTED_SEED_AUDIO_VOICE_SET,
  type OutputFormat,
  type ReferenceMode,
} from "../shared/seedAudioSpec.js";

export type { OutputFormat, ReferenceMode };

export type SeedAudioGenerateBody = {
  prompt?: string;
  voice?: string | null;
  referenceMode?: ReferenceMode;
  audioUrls?: string[];
  imageUrl?: string;
  outputFormat?: OutputFormat;
  sampleRate?: number;
  speed?: number;
  volume?: number;
  pitch?: number;
};

export type NormalizedSeedAudioInput = {
  prompt: string;
  voice?: string;
  audio_urls?: string[];
  image_url?: string;
  output_format: OutputFormat;
  sample_rate: number;
  speed: number;
  volume: number;
  pitch: number;
};

const nonEnglishScriptPattern =
  /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Hangul}\p{Script=Arabic}\p{Script=Cyrillic}\p{Script=Hebrew}\p{Script=Devanagari}\p{Script=Thai}\p{Script=Greek}]+/gu;
const audioMarkerPattern = /@Audio([1-9]\d*)/g;

function clampNumber(value: unknown, fallback: number, min: number, max: number) {
  const parsed = Number(value);
  if (!Number.isFinite(parsed)) return fallback;
  return Math.min(max, Math.max(min, parsed));
}

function promptRequestsEnglish(prompt: string) {
  return /\benglish\b/i.test(prompt);
}

function normalizeEnglishPromptText(prompt: string) {
  return prompt
    .normalize("NFKC")
    .replace(/[“”]/g, "\"")
    .replace(/[‘’]/g, "'")
    .replace(/[–—]/g, "-")
    .replace(nonEnglishScriptPattern, "")
    .replace(/[ \t]+/g, " ")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

export function withEnglishOnlyDirective(prompt: string) {
  const normalizedPrompt = normalizeEnglishPromptText(prompt);
  if (promptRequestsEnglish(normalizedPrompt)) return normalizedPrompt;
  return `${ENGLISH_ONLY_DIRECTIVE}\n\n${normalizedPrompt}`;
}

function extractAudioMarkers(prompt: string) {
  return Array.from(prompt.matchAll(audioMarkerPattern), (match) => Number(match[1]));
}

function validateReferenceInputs(referenceMode: ReferenceMode, audioUrls: string[], imageUrl: string, prompt: string) {
  if (audioUrls.length > MAX_AUDIO_REFERENCES) {
    throw new Error(`Seed Audio accepts up to ${MAX_AUDIO_REFERENCES} audio references.`);
  }

  if (audioUrls.length > 0 && imageUrl) {
    throw new Error("Use either audio references or an image reference, not both.");
  }

  const audioMarkers = extractAudioMarkers(prompt);
  if (!audioMarkers.length) return;

  if (referenceMode !== "audio") {
    throw new Error("@Audio markers require audio reference mode.");
  }

  for (const marker of audioMarkers) {
    if (marker > MAX_AUDIO_REFERENCES) {
      throw new Error("Only @Audio1, @Audio2, and @Audio3 are supported.");
    }
    if (marker > audioUrls.length) {
      throw new Error(`@Audio${marker} requires at least ${marker} audio references.`);
    }
  }
}

function normalizeOutputFormat(value: unknown): OutputFormat {
  return SUPPORTED_OUTPUT_FORMAT_SET.has(value as OutputFormat) ? (value as OutputFormat) : DEFAULT_OUTPUT_FORMAT;
}

function normalizeSampleRate(value: unknown) {
  const sampleRate = Number(value);
  return SUPPORTED_SAMPLE_RATE_SET.has(sampleRate) ? sampleRate : DEFAULT_SAMPLE_RATE;
}

function normalizeVoice(value: unknown) {
  const voice = String(value || "").trim();
  if (!voice) return "";
  if (!SUPPORTED_SEED_AUDIO_VOICE_SET.has(voice)) throw new Error("Unsupported Seed Audio voice preset.");
  return voice;
}

export function normalizeSeedAudioInput(body: SeedAudioGenerateBody): NormalizedSeedAudioInput {
  const rawPrompt = String(body.prompt || "").trim();
  if (!rawPrompt) {
    throw new Error("Prompt is required.");
  }

  const prompt = withEnglishOnlyDirective(rawPrompt);
  if (prompt.length > SEED_AUDIO_PROMPT_MAX_CHARACTERS) {
    throw new Error(
      `Prompt must be ${SEED_AUDIO_PROMPT_MAX_CHARACTERS} characters or fewer after the English-only directive is applied.`,
    );
  }

  const referenceMode: ReferenceMode =
    body.referenceMode === "audio" || body.referenceMode === "image" || body.referenceMode === "none"
      ? body.referenceMode
      : "none";
  const audioUrls = (body.audioUrls || []).map((url) => String(url || "").trim()).filter(Boolean);
  const imageUrl = String(body.imageUrl || "").trim();
  validateReferenceInputs(referenceMode, audioUrls, imageUrl, prompt);

  const voice = normalizeVoice(body.voice);
  const outputFormat = normalizeOutputFormat(body.outputFormat);
  const sampleRate = normalizeSampleRate(body.sampleRate);

  return {
    prompt,
    ...(voice ? { voice } : {}),
    ...(referenceMode === "audio" && audioUrls.length ? { audio_urls: audioUrls } : {}),
    ...(referenceMode === "image" && imageUrl ? { image_url: imageUrl } : {}),
    output_format: outputFormat,
    sample_rate: sampleRate,
    speed: Number(clampNumber(body.speed, 1, 0.5, 2).toFixed(2)),
    volume: Number(clampNumber(body.volume, 1, 0.5, 2).toFixed(2)),
    pitch: Math.round(clampNumber(body.pitch, 0, -12, 12)),
  };
}
