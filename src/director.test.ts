import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { applyDirectorOutputToSettings, directorPromptPreview } from "./director";
import type { SeedAudioDirectorOutput, SeedAudioSettings } from "./types";

const baseSettings: SeedAudioSettings = {
  prompt: "Create rain.",
  voice: "kian_en_zh",
  referenceMode: "audio",
  audioUrls: ["https://example.com/one.mp3", "", ""],
  imageUrl: "",
  outputFormat: "mp3",
  sampleRate: 24000,
  speed: 1,
  volume: 1,
  pitch: 0,
};

const readyOutput: SeedAudioDirectorOutput = {
  ready: true,
  reply: "I tightened the scene.",
  title: "Rain Signal",
  seed_prompt: "Create a 60-second English scene with rain and clear dialogue.",
  settings: {
    voice: null,
    output_format: "wav",
    sample_rate: 48000,
    speed: 1.25,
    volume: 0.85,
    pitch: -2,
  },
};

describe("applying Director output", () => {
  it("updates prompt and supported settings while preserving reference media", () => {
    const next = applyDirectorOutputToSettings(baseSettings, readyOutput);

    assert.equal(next.prompt, readyOutput.seed_prompt);
    assert.equal(next.voice, "");
    assert.equal(next.outputFormat, "wav");
    assert.equal(next.sampleRate, 48000);
    assert.equal(next.speed, 1.25);
    assert.equal(next.volume, 0.85);
    assert.equal(next.pitch, -2);
    assert.equal(next.referenceMode, "audio");
    assert.deepEqual(next.audioUrls, ["https://example.com/one.mp3", "", ""]);
    assert.equal(next.imageUrl, "");
  });

  it("leaves composer settings unchanged when the Director is not ready", () => {
    const output: SeedAudioDirectorOutput = {
      ...readyOutput,
      ready: false,
      title: "",
      seed_prompt: "",
    };

    assert.deepEqual(applyDirectorOutputToSettings(baseSettings, output), baseSettings);
  });

  it("preserves image references when applying a ready Director output", () => {
    const imageSettings: SeedAudioSettings = {
      ...baseSettings,
      referenceMode: "image",
      audioUrls: ["", "", ""],
      imageUrl: "https://example.com/reference.png",
    };

    const next = applyDirectorOutputToSettings(imageSettings, readyOutput);

    assert.equal(next.prompt, readyOutput.seed_prompt);
    assert.equal(next.referenceMode, "image");
    assert.equal(next.imageUrl, "https://example.com/reference.png");
    assert.deepEqual(next.audioUrls, ["", "", ""]);
  });

  it("shows the generated seed prompt for review before applying it", () => {
    assert.equal(directorPromptPreview(readyOutput), readyOutput.seed_prompt);
  });

  it("does not show an empty prompt preview for clarification responses", () => {
    const output: SeedAudioDirectorOutput = {
      ...readyOutput,
      ready: false,
      title: "",
      seed_prompt: "",
    };

    assert.equal(directorPromptPreview(output), "");
  });
});
