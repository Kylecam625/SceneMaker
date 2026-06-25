import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { buildChatMessages, normalizeChatResponse } from "./chat.js";

const baseSettings = {
  prompt: "Create an English rain scene.",
  voice: "",
  referenceMode: "none",
  audioUrls: ["", "", ""],
  imageUrl: "",
  outputFormat: "mp3",
  sampleRate: 24000,
  speed: 1,
  volume: 1,
  pitch: 0,
};

describe("chat response normalization", () => {
  it("preserves ordinary chat responses without forcing a draft", () => {
    const response = normalizeChatResponse(
      JSON.stringify({
        reply: "Tell me the mood and who is speaking.",
        mode: "chat",
        draft: null,
      }),
      baseSettings,
    );

    assert.equal(response.mode, "chat");
    assert.equal(response.reply, "Tell me the mood and who is speaking.");
    assert.equal(response.draft, null);
  });

  it("attaches server validation to ready drafts", () => {
    const response = normalizeChatResponse(
      JSON.stringify({
        reply: "Here is a ready Seed Audio prompt.",
        mode: "draft",
        draft: {
          title: "Rain Store Mystery",
          seed_prompt: "Create a short English suspense scene in a rainy store.",
          settings: {
            voice: null,
            output_format: "mp3",
            sample_rate: 24000,
            speed: 1,
            volume: 1,
            pitch: 0,
          },
          validation: {
            ok: false,
            character_count: 0,
            max_characters: 2048,
            warnings: ["model supplied stale warning"],
            errors: ["model supplied stale error"],
          },
        },
      }),
      baseSettings,
    );

    assert.equal(response.mode, "draft");
    assert.equal(response.draft?.validation.ok, true);
    assert.deepEqual(response.draft?.validation.errors, []);
    assert.equal(response.draft?.validation.character_count, response.draft?.seed_prompt.length);
  });

  it("does not return invalid drafts to the UI as ready prompt cards", () => {
    const response = normalizeChatResponse(
      JSON.stringify({
        reply: "Here is a draft.",
        mode: "draft",
        draft: {
          title: "Broken Reference",
          seed_prompt: "Create an English scene using @Audio1.",
          settings: {
            voice: null,
            output_format: "mp3",
            sample_rate: 24000,
            speed: 1,
            volume: 1,
            pitch: 0,
          },
          validation: {
            ok: true,
            character_count: 38,
            max_characters: 2048,
            warnings: [],
            errors: [],
          },
        },
      }),
      baseSettings,
    );

    assert.equal(response.mode, "clarify");
    assert.equal(response.draft, null);
    assert.match(response.reply, /audio reference mode/i);
  });
});

describe("chat message builder", () => {
  it("keeps only the last 10 conversation messages", () => {
    const messages = buildChatMessages({
      message: "Make the final prompt.",
      settings: baseSettings,
      history: Array.from({ length: 12 }, (_, index) => ({
        role: index % 2 === 0 ? ("user" as const) : ("assistant" as const),
        content: `message ${index}`,
      })),
    });

    const userContent = messages.at(-1)?.content || "";
    assert.equal(userContent.includes("User: message 0\n"), false);
    assert.equal(userContent.includes("Assistant: message 1\n"), false);
    assert.equal(userContent.includes("User: message 2\n"), true);
    assert.equal(userContent.includes("Assistant: message 11"), true);
  });
});
