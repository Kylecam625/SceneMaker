import type { OutputFormat, ReferenceMode, SampleRate } from "../shared/seedAudioSpec";

export type { OutputFormat, ReferenceMode, SampleRate };

export type SeedAudioSettings = {
  prompt: string;
  voice: string;
  referenceMode: ReferenceMode;
  audioUrls: string[];
  imageUrl: string;
  outputFormat: OutputFormat;
  sampleRate: SampleRate;
  speed: number;
  volume: number;
  pitch: number;
};

export type SeedAudioDirectorSettings = {
  voice: string | null;
  output_format: OutputFormat;
  sample_rate: SampleRate;
  speed: number;
  volume: number;
  pitch: number;
};

export type SeedAudioDirectorOutput = {
  ready: boolean;
  reply: string;
  title: string;
  seed_prompt: string;
  settings: SeedAudioDirectorSettings;
};

export type SeedAudioDraftValidation = {
  ok: boolean;
  character_count: number;
  max_characters: number;
  warnings: string[];
  errors: string[];
};

export type SeedAudioDraft = {
  title: string;
  seed_prompt: string;
  settings: SeedAudioDirectorSettings;
  validation: SeedAudioDraftValidation;
};

export type ChatResponse = {
  reply: string;
  mode: "chat" | "clarify" | "draft" | "revision";
  draft: SeedAudioDraft | null;
};

export type AudioFile = {
  url: string;
  downloadUrl?: string;
  fileName?: string;
  fileSize?: number;
  contentType?: string;
  content_type?: string | null;
  file_name?: string | null;
  file_size?: number | null;
  sample_rate?: number | null;
  bitrate?: string | number | null;
  channels?: number | null;
};

export type Generation = {
  id: string;
  title: string;
  createdAt: string;
  requestId?: string;
  prompt: string;
  settings: SeedAudioSettings;
  audio: AudioFile;
  logs: string[];
};

export type CoachMessage = {
  id: string;
  role: "user" | "assistant";
  content: string;
  directorOutput?: SeedAudioDirectorOutput;
  createdAt: string;
  offline?: boolean;
};
