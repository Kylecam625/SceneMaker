import type { SeedAudioSettings } from "./types";

function formatPitch(value: number) {
  return `${value > 0 ? "+" : ""}${value} st`;
}

export function buildSettingsSummary(settings: SeedAudioSettings) {
  const summary = [`${settings.outputFormat.toUpperCase()} at ${settings.sampleRate.toLocaleString()} Hz`];

  if (settings.referenceMode === "audio") {
    const referenceCount = settings.audioUrls.filter(Boolean).length;
    summary.push(referenceCount ? `${referenceCount} audio ref${referenceCount === 1 ? "" : "s"}` : "Audio refs off");
  } else if (settings.referenceMode === "image") {
    summary.push(settings.imageUrl ? "Image ref" : "Image ref off");
  } else {
    summary.push("No refs");
  }

  if (settings.speed !== 1) summary.push(`Speed ${settings.speed.toFixed(2)}x`);
  if (settings.volume !== 1) summary.push(`Volume ${settings.volume.toFixed(2)}x`);
  if (settings.pitch !== 0) summary.push(`Pitch ${formatPitch(settings.pitch)}`);

  if (summary.length === 2) summary.push("Default controls");
  return summary;
}
