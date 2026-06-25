export type OutputFormat = "wav" | "mp3" | "pcm" | "ogg_opus";
export type ReferenceMode = "none" | "audio" | "image";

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

export const outputFormats = new Set<OutputFormat>(["wav", "mp3", "pcm", "ogg_opus"]);
export const sampleRates = new Set([8000, 16000, 24000, 32000, 44100, 48000]);
export const seedAudioVoices = new Set([
  "vivi_mixed_en_zh_ja_es_id",
  "mindy_en_es_id_pt_zh",
  "kian_en_zh",
  "cedric_en_zh",
  "sophie_en_zh",
  "jean_en_zh",
  "magnus_en_zh",
  "mabel_en_zh",
  "nadia_en_zh",
  "opal_en_zh",
  "pearl_en_zh",
  "quentin_en_zh",
  "corinne_mixed_en_zh",
  "esther_mixed_en_zh",
  "lyla_mixed_en_zh",
  "tracy_es_zh",
  "sandy_es_mixed_en_zh",
  "felix_zh",
  "celeste_zh",
  "monkey_king_zh",
]);

const englishOnlyDirective =
  "English-only output. Use English for all speech, dialogue, narration, lyrics, and vocalizations.";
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
  return `${englishOnlyDirective}\n\n${normalizedPrompt}`;
}

function extractAudioMarkers(prompt: string) {
  return Array.from(prompt.matchAll(audioMarkerPattern), (match) => Number(match[1]));
}

function validateReferenceInputs(referenceMode: ReferenceMode, audioUrls: string[], imageUrl: string, prompt: string) {
  if (audioUrls.length > 3) {
    throw new Error("Seed Audio accepts up to 3 audio references.");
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
    if (marker > 3) {
      throw new Error("Only @Audio1, @Audio2, and @Audio3 are supported.");
    }
    if (marker > audioUrls.length) {
      throw new Error(`@Audio${marker} requires at least ${marker} audio references.`);
    }
  }
}

function normalizeOutputFormat(value: unknown): OutputFormat {
  return outputFormats.has(value as OutputFormat) ? (value as OutputFormat) : "mp3";
}

function normalizeSampleRate(value: unknown) {
  const sampleRate = Number(value);
  return sampleRates.has(sampleRate) ? sampleRate : 24000;
}

function normalizeVoice(value: unknown) {
  const voice = String(value || "").trim();
  if (!voice) return "";
  if (!seedAudioVoices.has(voice)) throw new Error("Unsupported Seed Audio voice preset.");
  return voice;
}

export function normalizeSeedAudioInput(body: SeedAudioGenerateBody): NormalizedSeedAudioInput {
  const rawPrompt = String(body.prompt || "").trim();
  if (!rawPrompt) {
    throw new Error("Prompt is required.");
  }

  const prompt = withEnglishOnlyDirective(rawPrompt);
  if (prompt.length > 2048) {
    throw new Error("Prompt must be 2048 characters or fewer after the English-only directive is applied.");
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
