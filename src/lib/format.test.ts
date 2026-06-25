import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { formatDate, titleFromPrompt } from "./format";

describe("UI formatting helpers", () => {
  it("creates concise titles from prompts", () => {
    assert.equal(titleFromPrompt("Generate a short English rain scene."), "A short English rain scene.");
    assert.equal(titleFromPrompt("   "), "Untitled scene");
  });

  it("formats dates for generation cards", () => {
    assert.match(formatDate("2026-06-25T12:00:00.000Z"), /2026/);
  });
});
