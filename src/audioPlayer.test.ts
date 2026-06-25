import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { buildAudioFacts, getTransportControls, formatPlaybackTime, formatRemainingTime } from "./audioPlayer";
import type { Generation } from "./types";

const baseGeneration: Generation = {
  id: "gen_test",
  title: "Rain scene",
  createdAt: "2026-06-25T10:00:00.000Z",
  prompt: "Generate rain, dialogue, and distant thunder.",
  settings: {
    prompt: "Generate rain, dialogue, and distant thunder.",
    voice: "",
    referenceMode: "none",
    audioUrls: ["", "", ""],
    imageUrl: "",
    outputFormat: "mp3",
    sampleRate: 24000,
    speed: 1,
    volume: 1,
    pitch: 0,
  },
  audio: {
    url: "https://example.com/audio.mp3",
    file_size: 1_572_864,
    sample_rate: 44100,
    bitrate: "128000",
    channels: 2,
    content_type: "audio/mpeg",
  },
  logs: [],
};

describe("audio player helpers", () => {
  it("formats elapsed playback time for short and hour-long audio", () => {
    assert.equal(formatPlaybackTime(0), "0:00");
    assert.equal(formatPlaybackTime(65.8), "1:05");
    assert.equal(formatPlaybackTime(3661.2), "1:01:01");
    assert.equal(formatPlaybackTime(Number.NaN), "0:00");
  });

  it("formats remaining playback time when duration is known", () => {
    assert.equal(formatRemainingTime(61, 185), "-2:04");
    assert.equal(formatRemainingTime(185, 185), "-0:00");
    assert.equal(formatRemainingTime(5, 0), "--:--");
    assert.equal(formatRemainingTime(5, Number.NaN), "--:--");
  });

  it("builds concise audio facts from generation settings and returned file metadata", () => {
    assert.deepEqual(buildAudioFacts(baseGeneration, 185), [
      "MP3",
      "44,100 Hz",
      "2 ch",
      "128 kbps",
      "1.5 MB",
      "3:05",
    ]);
  });

  it("exposes separate play and pause control state", () => {
    assert.deepEqual(getTransportControls(false), {
      playDisabled: false,
      pauseDisabled: true,
      statusLabel: "Ready",
    });

    assert.deepEqual(getTransportControls(true), {
      playDisabled: true,
      pauseDisabled: false,
      statusLabel: "Playing",
    });
  });
});
