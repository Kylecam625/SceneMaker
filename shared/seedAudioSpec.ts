export const SEED_AUDIO_MODEL_ID = "bytedance/seed-audio-1.0";
export const SEED_AUDIO_PROMPT_MAX_CHARACTERS = 2048;
export const SEED_AUDIO_DIRECTOR_TARGET_MAX_CHARACTERS = 1900;
export const MAX_AUDIO_REFERENCES = 3;
export const ENGLISH_ONLY_DIRECTIVE =
  "English-only output. Use English for all speech, dialogue, narration, lyrics, and vocalizations.";

export const SUPPORTED_OUTPUT_FORMATS = ["wav", "mp3", "pcm", "ogg_opus"] as const;
export type OutputFormat = (typeof SUPPORTED_OUTPUT_FORMATS)[number];
export const DEFAULT_OUTPUT_FORMAT: OutputFormat = "mp3";
export const SUPPORTED_OUTPUT_FORMAT_SET = new Set<OutputFormat>(SUPPORTED_OUTPUT_FORMATS);

export const SUPPORTED_SAMPLE_RATES = [8000, 16000, 24000, 32000, 44100, 48000] as const;
export type SampleRate = (typeof SUPPORTED_SAMPLE_RATES)[number];
export const DEFAULT_SAMPLE_RATE: SampleRate = 24000;
export const SUPPORTED_SAMPLE_RATE_SET = new Set<number>(SUPPORTED_SAMPLE_RATES);

export type ReferenceMode = "none" | "audio" | "image";

export const SEED_AUDIO_VOICE_OPTIONS = [
  { id: "vivi_mixed_en_zh_ja_es_id", label: "Vivi", meta: "EN ZH JA ES ID" },
  { id: "mindy_en_es_id_pt_zh", label: "Mindy", meta: "EN ES ID PT ZH" },
  { id: "kian_en_zh", label: "Kian", meta: "EN ZH" },
  { id: "cedric_en_zh", label: "Cedric", meta: "EN ZH" },
  { id: "sophie_en_zh", label: "Sophie", meta: "EN ZH" },
  { id: "jean_en_zh", label: "Jean", meta: "EN ZH" },
  { id: "magnus_en_zh", label: "Magnus", meta: "EN ZH" },
  { id: "mabel_en_zh", label: "Mabel", meta: "EN ZH" },
  { id: "nadia_en_zh", label: "Nadia", meta: "EN ZH" },
  { id: "opal_en_zh", label: "Opal", meta: "EN ZH" },
  { id: "pearl_en_zh", label: "Pearl", meta: "EN ZH" },
  { id: "quentin_en_zh", label: "Quentin", meta: "EN ZH" },
  { id: "corinne_mixed_en_zh", label: "Corinne", meta: "Mixed EN ZH" },
  { id: "esther_mixed_en_zh", label: "Esther", meta: "Mixed EN ZH" },
  { id: "lyla_mixed_en_zh", label: "Lyla", meta: "Mixed EN ZH" },
  { id: "tracy_es_zh", label: "Tracy", meta: "ES ZH" },
  { id: "sandy_es_mixed_en_zh", label: "Sandy", meta: "ES Mixed EN ZH" },
  { id: "felix_zh", label: "Felix", meta: "ZH" },
  { id: "celeste_zh", label: "Celeste", meta: "ZH" },
  { id: "monkey_king_zh", label: "Monkey King", meta: "ZH" },
] as const;

export const SUPPORTED_SEED_AUDIO_VOICES = SEED_AUDIO_VOICE_OPTIONS.map((voice) => voice.id);
export type SeedAudioVoice = (typeof SUPPORTED_SEED_AUDIO_VOICES)[number];
export const SUPPORTED_SEED_AUDIO_VOICE_SET = new Set<string>(SUPPORTED_SEED_AUDIO_VOICES);
