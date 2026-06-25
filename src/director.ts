import type { SeedAudioDirectorOutput, SeedAudioSettings } from "./types";

export function directorPromptPreview(output: SeedAudioDirectorOutput) {
  return output.ready ? output.seed_prompt.trim() : "";
}

export function applyDirectorOutputToSettings(
  currentSettings: SeedAudioSettings,
  output: SeedAudioDirectorOutput,
): SeedAudioSettings {
  if (!output.ready) return currentSettings;

  return {
    ...currentSettings,
    prompt: output.seed_prompt,
    voice: output.settings.voice || "",
    outputFormat: output.settings.output_format,
    sampleRate: output.settings.sample_rate,
    speed: output.settings.speed,
    volume: output.settings.volume,
    pitch: output.settings.pitch,
  };
}
