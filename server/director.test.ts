import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  buildDirectorUserContent,
  parseDirectorOutput,
  shouldRetryDirectorOutput,
} from "./director";

const validReadyOutput = JSON.stringify({
  ready: true,
  reply: "I made the robot more synthetic and kept the warm ending.",
  title: "Within Emotional Range",
  seed_prompt: "Create a 60-second intimate English sci-fi scene. Do not speak headings.",
  settings: {
    voice: null,
    output_format: "mp3",
    sample_rate: 24000,
    speed: 1,
    volume: 1,
    pitch: 0,
  },
});

describe("Seed Audio Director output", () => {
  it("parses a valid ready response with supported settings", () => {
    const output = parseDirectorOutput(validReadyOutput);

    assert.equal(output.ready, true);
    assert.equal(output.title, "Within Emotional Range");
    assert.equal(output.seed_prompt, "Create a 60-second intimate English sci-fi scene. Do not speak headings.");
    assert.deepEqual(output.settings, {
      voice: null,
      output_format: "mp3",
      sample_rate: 24000,
      speed: 1,
      volume: 1,
      pitch: 0,
    });
  });

  it("defaults unsupported settings intentionally", () => {
    const output = parseDirectorOutput(
      JSON.stringify({
        ready: true,
        reply: "Done.",
        title: "Defaults",
        seed_prompt: "Create a 60-second English scene.",
        settings: {
          voice: "unknown_voice",
          output_format: "flac",
          sample_rate: 12345,
          speed: 9,
          volume: -1,
          pitch: 99,
        },
      }),
    );

    assert.deepEqual(output.settings, {
      voice: null,
      output_format: "mp3",
      sample_rate: 24000,
      speed: 1,
      volume: 1,
      pitch: 0,
    });
  });

  it("requires ready false responses to carry empty title and seed prompt", () => {
    assert.throws(
      () =>
        parseDirectorOutput(
          JSON.stringify({
            ready: false,
            reply: "What duration should this be?",
            title: "Not allowed",
            seed_prompt: "Create a scene anyway.",
            settings: {
              voice: null,
              output_format: "mp3",
              sample_rate: 24000,
              speed: 1,
              volume: 1,
              pitch: 0,
            },
          }),
        ),
      /ready false responses must have empty title and seed_prompt/,
    );
  });

  it("requests one retry when the seed prompt is over the application limit", () => {
    const output = parseDirectorOutput(
      JSON.stringify({
        ready: true,
        reply: "Done.",
        title: "Too Long",
        seed_prompt: "a".repeat(2001),
        settings: {
          voice: null,
          output_format: "mp3",
          sample_rate: 24000,
          speed: 1,
          volume: 1,
          pitch: 0,
        },
      }),
    );

    assert.equal(shouldRetryDirectorOutput(output), true);
  });

  it("builds app context separate from the user's request", () => {
    const content = buildDirectorUserContent({
      message: "Make a warm robot scene.",
      currentPrompt: "A previous scene.",
      settings: {
        voice: "kian_en_zh",
        referenceMode: "audio",
        audioUrls: ["https://example.com/one.mp3", "", "https://example.com/three.mp3"],
        imageUrl: "",
        outputFormat: "wav",
        sampleRate: 48000,
        speed: 1.1,
        volume: 0.9,
        pitch: -1,
      },
      conversation: "User: make it softer",
    });

    assert.match(content, /<app_context>/);
    assert.match(content, /target_duration_seconds: 60/);
    assert.match(content, /selected_voice: kian_en_zh/);
    assert.match(content, /audio_reference_count: 2/);
    assert.match(content, /has_image_reference: false/);
    assert.match(content, /output_format: wav/);
    assert.match(content, /sample_rate: 48000/);
    assert.match(content, /<user_request>\nMake a warm robot scene\.\n<\/user_request>/);
  });
});
