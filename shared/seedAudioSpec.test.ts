import assert from "node:assert/strict";
import { describe, it } from "node:test";

import {
  DEFAULT_OUTPUT_FORMAT,
  DEFAULT_SAMPLE_RATE,
  ENGLISH_ONLY_DIRECTIVE,
  MAX_AUDIO_REFERENCES,
  SEED_AUDIO_MODEL_ID,
  SEED_AUDIO_PROMPT_MAX_CHARACTERS,
  SUPPORTED_OUTPUT_FORMATS,
  SUPPORTED_SAMPLE_RATES,
  SUPPORTED_SEED_AUDIO_VOICES,
} from "./seedAudioSpec.js";

describe("shared Seed Audio spec", () => {
  it("exports the model limits and supported settings used by client and server", () => {
    assert.equal(SEED_AUDIO_MODEL_ID, "bytedance/seed-audio-1.0");
    assert.equal(SEED_AUDIO_PROMPT_MAX_CHARACTERS, 2048);
    assert.equal(MAX_AUDIO_REFERENCES, 3);
    assert.match(ENGLISH_ONLY_DIRECTIVE, /English-only output/);
    assert.deepEqual(SUPPORTED_OUTPUT_FORMATS, ["wav", "mp3", "pcm", "ogg_opus"]);
    assert.equal(DEFAULT_OUTPUT_FORMAT, "mp3");
    assert.deepEqual(SUPPORTED_SAMPLE_RATES, [8000, 16000, 24000, 32000, 44100, 48000]);
    assert.equal(DEFAULT_SAMPLE_RATE, 24000);
    assert.ok(SUPPORTED_SEED_AUDIO_VOICES.includes("kian_en_zh"));
    assert.ok(SUPPORTED_SEED_AUDIO_VOICES.includes("monkey_king_zh"));
  });
});
