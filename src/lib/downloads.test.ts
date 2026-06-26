import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { generationDownloadHref, generationDownloadName } from "./downloads";
import type { Generation } from "../types";

const generation = {
  id: "gen_test_123",
  title: "Rainy Robot Room",
  createdAt: "2026-06-25T23:52:15.803Z",
  prompt: "Create a rainy robot scene.",
  settings: {
    prompt: "Create a rainy robot scene.",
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
    url: "/media/generations/gen_test_123/audio.mp3",
    downloadUrl: "/api/generations/gen_test_123/download",
    fileName: "audio.mp3",
  },
  logs: [],
} satisfies Generation;

describe("generation download links", () => {
  it("uses the attachment endpoint when available", () => {
    assert.equal(generationDownloadHref(generation), "/api/generations/gen_test_123/download");
  });

  it("provides a stable mp3 filename for browser downloads", () => {
    assert.equal(generationDownloadName(generation), "scenemaker-gen_test_123.mp3");
  });
});
