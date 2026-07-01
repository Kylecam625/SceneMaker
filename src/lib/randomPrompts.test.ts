import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { pickRandomPrompt, randomPromptStarters } from "./randomPrompts";

describe("random prompt starters", () => {
  it("returns a starter from the curated list", () => {
    assert.equal(pickRandomPrompt("", () => 0), randomPromptStarters[0]);
  });

  it("avoids repeating the current input when another starter is available", () => {
    const prompt = pickRandomPrompt(randomPromptStarters[0], () => 0);

    assert.notEqual(prompt, randomPromptStarters[0]);
    assert.equal(randomPromptStarters.includes(prompt), true);
  });

  it("handles high random values without overflowing the list", () => {
    assert.equal(pickRandomPrompt("", () => 1), randomPromptStarters.at(-1));
  });
});
