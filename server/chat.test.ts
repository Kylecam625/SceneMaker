import assert from "node:assert/strict";
import { describe, it } from "node:test";

import type OpenAI from "openai";

import { buildChatMessages, createChatResponse, normalizeChatResponse } from "./chat.js";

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

describe("chat response creation", () => {
  it("continues validation tool rounds until the model returns final JSON", async () => {
    const toolSettings = {
      voice: null,
      output_format: "mp3",
      sample_rate: 24000,
      speed: 1,
      volume: 1,
      pitch: 0,
    };
    const finalPrompt = "Create a concise English rain scene with a friendly robot voice.";
    const calls: unknown[] = [];
    const openai = {
      responses: {
        create: async (params: unknown) => {
          calls.push(params);
          if (calls.length === 1) {
            return {
              output_text: "",
              output: [
                {
                  type: "function_call",
                  name: "validate_seed_audio_draft",
                  call_id: "call_first",
                  arguments: JSON.stringify({
                    seed_prompt: "Too long. ".repeat(260),
                    settings: toolSettings,
                  }),
                },
              ],
            };
          }

          if (calls.length === 2) {
            return {
              output_text: "",
              output: [
                {
                  type: "function_call",
                  name: "validate_seed_audio_draft",
                  call_id: "call_second",
                  arguments: JSON.stringify({
                    seed_prompt: finalPrompt,
                    settings: toolSettings,
                  }),
                },
              ],
            };
          }

          return {
            output_text: JSON.stringify({
              reply: "Here is a ready prompt.",
              mode: "draft",
              draft: {
                title: "Robot Rain Scene",
                seed_prompt: finalPrompt,
                settings: toolSettings,
                validation: {
                  ok: true,
                  character_count: finalPrompt.length,
                  max_characters: 2048,
                  warnings: [],
                  errors: [],
                },
              },
            }),
            output: [],
          };
        },
      },
    } as unknown as OpenAI;

    const response = await createChatResponse(
      openai,
      { message: "Make a robot rain scene.", settings: baseSettings, history: [] },
      { model: "gpt-test" },
    );

    assert.equal(calls.length, 3);
    assert.equal(response.mode, "draft");
    assert.equal(response.draft?.seed_prompt, finalPrompt);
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
