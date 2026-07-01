import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { validateSeedAudioDraft } from "./seedAudioValidation.js";

const baseSettings = {
  voice: null,
  referenceMode: "none",
  audioUrls: ["", "", ""],
  imageUrl: "",
  outputFormat: "mp3",
  sampleRate: 24000,
  speed: 1,
  volume: 1,
  pitch: 0,
};

describe("Seed Audio draft validation", () => {
  it("accepts a valid prompt and returns normalized character count", () => {
    const result = validateSeedAudioDraft("Create a short English rain scene.", baseSettings);

    assert.equal(result.ok, true);
    assert.equal(result.normalizedPrompt, "Create a short English rain scene.");
    assert.equal(result.character_count, result.normalizedPrompt.length);
    assert.equal(result.max_characters, 2048);
    assert.deepEqual(result.errors, []);
  });

  it("warns when a draft exceeds the preferred director target but is still under the API limit", () => {
    const result = validateSeedAudioDraft(`English ${"a".repeat(1901)}`, baseSettings);

    assert.equal(result.ok, true);
    assert.match(result.warnings.join("\n"), /1,900/);
  });

  it("fails prompts over the final normalized character limit", () => {
    const result = validateSeedAudioDraft(`English ${"a".repeat(2050)}`, baseSettings);

    assert.equal(result.ok, false);
    assert.match(result.errors.join("\n"), /2048/);
  });

  it("rejects bad audio and image reference markers before generation", () => {
    const audioOutsideMode = validateSeedAudioDraft("Create an English scene using @Audio1.", baseSettings);
    assert.equal(audioOutsideMode.ok, false);
    assert.match(audioOutsideMode.errors.join("\n"), /audio reference mode/);

    const missingReference = validateSeedAudioDraft("Create an English scene using @Audio2.", {
      ...baseSettings,
      referenceMode: "audio",
      audioUrls: ["https://example.com/voice.mp3", "", ""],
    });
    assert.equal(missingReference.ok, false);
    assert.match(missingReference.errors.join("\n"), /@Audio2 requires at least 2 audio references/);

    const unsupportedMarker = validateSeedAudioDraft("Create an English scene using @Audio4.", {
      ...baseSettings,
      referenceMode: "audio",
      audioUrls: ["1", "2", "3"],
    });
    assert.equal(unsupportedMarker.ok, false);
    assert.match(unsupportedMarker.errors.join("\n"), /Only @Audio1, @Audio2, and @Audio3/);

    const fakeImageMarker = validateSeedAudioDraft("Create an English scene from @Image1.", {
      ...baseSettings,
      referenceMode: "image",
      imageUrl: "https://example.com/ref.png",
    });
    assert.equal(fakeImageMarker.ok, false);
    assert.match(fakeImageMarker.errors.join("\n"), /no @Image syntax/i);
  });

  it("rejects combined audio and image references", () => {
    const result = validateSeedAudioDraft("Create an English scene.", {
      ...baseSettings,
      referenceMode: "audio",
      audioUrls: ["https://example.com/voice.mp3", "", ""],
      imageUrl: "https://example.com/ref.png",
    });

    assert.equal(result.ok, false);
    assert.match(result.errors.join("\n"), /either audio references or an image reference/);
  });

  it("rejects unsupported settings", () => {
    const result = validateSeedAudioDraft("Create an English scene.", {
      ...baseSettings,
      voice: "unknown_voice",
      outputFormat: "flac",
      sampleRate: 12345,
      speed: 3,
      volume: 0.25,
      pitch: 99,
    });

    assert.equal(result.ok, false);
    assert.match(result.errors.join("\n"), /Unsupported Seed Audio voice preset/);
    assert.match(result.errors.join("\n"), /output format/);
    assert.match(result.errors.join("\n"), /sample rate/);
    assert.match(result.errors.join("\n"), /speed/);
    assert.match(result.errors.join("\n"), /volume/);
    assert.match(result.errors.join("\n"), /pitch/);
  });
});
