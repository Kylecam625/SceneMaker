export type OutputFormat = "wav" | "mp3" | "pcm" | "ogg_opus";
export type ReferenceMode = "none" | "audio" | "image";
export type SampleRate = 8000 | 16000 | 24000 | 32000 | 44100 | 48000;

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

export type AudioFile = {
  url: string;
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
