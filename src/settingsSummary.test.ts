import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { buildSettingsSummary } from "./settingsSummary";
import type { SeedAudioSettings } from "./types";

const baseSettings: SeedAudioSettings = {
  prompt: "Generate a short tone.",
  voice: "",
  referenceMode: "none",
  audioUrls: ["", "", ""],
  imageUrl: "",
  outputFormat: "mp3",
  sampleRate: 24000,
  speed: 1,
  volume: 1,
  pitch: 0,
};

describe("settings summary", () => {
  it("summarizes default output settings without noisy defaults", () => {
    assert.deepEqual(buildSettingsSummary(baseSettings), ["MP3 at 24,000 Hz", "No refs", "Default controls"]);
  });

  it("includes active references and changed playback controls", () => {
    assert.deepEqual(
      buildSettingsSummary({
        ...baseSettings,
        referenceMode: "audio",
        audioUrls: ["https://example.com/one.mp3", "", "https://example.com/two.mp3"],
        outputFormat: "wav",
        sampleRate: 48000,
        speed: 1.25,
        pitch: -2,
      }),
      ["WAV at 48,000 Hz", "2 audio refs", "Speed 1.25x", "Pitch -2 st"],
    );
  });
});
