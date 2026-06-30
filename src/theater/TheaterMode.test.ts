import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { resolveSelectedGenerationId } from "./TheaterMode";
import type { Generation } from "../types";

function generation(id: string): Generation {
  return {
    id,
    title: `Generation ${id}`,
    createdAt: "2026-06-27T00:00:00.000Z",
    prompt: "Create audio.",
    settings: {
      prompt: "Create audio.",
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
    audio: { url: `/media/generations/${id}/audio.mp3` },
    logs: [],
  };
}

describe("TheaterMode helpers", () => {
  it("keeps an existing generation selection when it is still present", () => {
    assert.equal(resolveSelectedGenerationId([generation("one"), generation("two")], "two"), "two");
  });

  it("falls back to the newest generation when the current selection is stale", () => {
    assert.equal(resolveSelectedGenerationId([generation("newest"), generation("older")], "deleted"), "newest");
  });

  it("clears the selection when no generations are available", () => {
    assert.equal(resolveSelectedGenerationId([], "deleted"), "");
  });
});
