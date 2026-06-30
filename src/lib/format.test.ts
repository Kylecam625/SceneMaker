import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { formatDate, generationDisplayTitle, generationPromptPreview, titleFromPrompt } from "./format";

describe("UI formatting helpers", () => {
  it("creates concise titles from prompts", () => {
    assert.equal(titleFromPrompt("Generate a short English rain scene."), "A short English rain scene.");
    assert.equal(
      titleFromPrompt("English-only output.\n\nSETTING: A dark apartment kitchen at midnight with rain."),
      "A dark apartment kitchen at midnight with rain.",
    );
    assert.equal(titleFromPrompt("   "), "Untitled scene");
  });

  it("replaces boilerplate saved titles with prompt-derived display titles", () => {
    const prompt = "English-only output.\n\nSETTING: A dark apartment kitchen at midnight with rain.";

    assert.equal(generationDisplayTitle("English-only output. Use English for all speech", prompt), "A dark apartment kitchen at midnight with rain.");
    assert.equal(generationDisplayTitle("Rainy Robot Room", prompt), "Rainy Robot Room");
  });

  it("formats dates for generation cards", () => {
    assert.match(formatDate("2026-06-25T12:00:00.000Z"), /2026/);
  });

  it("creates short generation prompt previews for audio cards", () => {
    const prompt = [
      "English-only output. Use English for all speech, dialogue, narration, lyrics, and vocalizations.",
      "",
      "SETTING: A dark apartment kitchen at midnight, horror-comedy style. Rain lashes the window. Tiny claws skitter across tile.",
      "",
      "VOICES: The man sounds terrified and out of breath. The rat sounds theatrical.",
      "",
      "SCRIPT: The man gasps, \"Get away from me!\" The rat demands cheese.",
    ].join("\n");

    const preview = generationPromptPreview(prompt);

    assert.match(preview, /^A dark apartment kitchen at midnight/);
    assert.equal(preview.includes("VOICES:"), false);
    assert.equal(preview.includes("SCRIPT:"), false);
    assert.ok(preview.length <= 180);
  });

  it("truncates unstructured prompt previews", () => {
    const preview = generationPromptPreview("Generate ".repeat(80));

    assert.ok(preview.length <= 180);
    assert.match(preview, /\.\.\.$/);
  });
});
