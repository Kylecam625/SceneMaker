import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { normalizeSeedAudioInput } from "./seedAudio";

const baseRequest = {
  prompt: "Create a short English scene. Use @Audio1 as Mara's voice identity.",
  voice: "",
  referenceMode: "audio" as const,
  audioUrls: ["https://example.com/voice.mp3"],
  imageUrl: "",
  outputFormat: "mp3" as const,
  sampleRate: 24000,
  speed: 1,
  volume: 1,
  pitch: 0,
};

describe("Seed Audio input validation", () => {
  it("allows @Audio1 when one audio reference exists", () => {
    const input = normalizeSeedAudioInput(baseRequest);

    assert.deepEqual(input.audio_urls, ["https://example.com/voice.mp3"]);
    assert.equal(input.image_url, undefined);
  });

  it("rejects @Audio2 when only one audio reference exists", () => {
    assert.throws(
      () =>
        normalizeSeedAudioInput({
          ...baseRequest,
          prompt: "Create a short English scene. Use @Audio2 as the caller's voice identity.",
        }),
      /@Audio2 requires at least 2 audio references/,
    );
  });

  it("rejects audio URLs and an image URL in the same request", () => {
    assert.throws(
      () =>
        normalizeSeedAudioInput({
          ...baseRequest,
          imageUrl: "https://example.com/reference.png",
        }),
      /Use either audio references or an image reference, not both/,
    );
  });

  it("rejects more than three audio URLs instead of silently dropping extras", () => {
    assert.throws(
      () =>
        normalizeSeedAudioInput({
          ...baseRequest,
          audioUrls: [
            "https://example.com/one.mp3",
            "https://example.com/two.mp3",
            "https://example.com/three.mp3",
            "https://example.com/four.mp3",
          ],
        }),
      /Seed Audio accepts up to 3 audio references/,
    );
  });

  it("rejects @Audio markers outside audio reference mode", () => {
    assert.throws(
      () =>
        normalizeSeedAudioInput({
          ...baseRequest,
          prompt: "Create a short English scene. Use @Audio1 as the hero's voice.",
          referenceMode: "image",
          audioUrls: [""],
          imageUrl: "https://example.com/reference.png",
        }),
      /@Audio markers require audio reference mode/,
    );
  });
});
