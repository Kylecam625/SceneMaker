import assert from "node:assert/strict";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { afterEach, describe, it } from "node:test";

import { generateTheaterSceneImage } from "./theater.js";

let tempRoot = "";
const originalTheaterImageModel = process.env.OPENAI_THEATER_IMAGE_MODEL;

afterEach(async () => {
  if (tempRoot) await fs.rm(tempRoot, { recursive: true, force: true });
  tempRoot = "";
  if (originalTheaterImageModel === undefined) {
    delete process.env.OPENAI_THEATER_IMAGE_MODEL;
  } else {
    process.env.OPENAI_THEATER_IMAGE_MODEL = originalTheaterImageModel;
  }
});

describe("theater image generation chaining", () => {
  it("uses text generation for the first scene and previous image edit for later scenes", async () => {
    tempRoot = await fs.mkdtemp(path.join(os.tmpdir(), "scenemaker-images-"));
    const firstOutput = path.join(tempRoot, "scene-01.jpg");
    const secondOutput = path.join(tempRoot, "scene-02.jpg");
    const calls: Array<{ method: string; body: Record<string, unknown> }> = [];
    const openai = {
      images: {
        generate: async (body: Record<string, unknown>) => {
          calls.push({ method: "generate", body });
          return { data: [{ b64_json: Buffer.from("first").toString("base64") }] };
        },
        edit: async (body: Record<string, unknown>) => {
          calls.push({ method: "edit", body });
          return { data: [{ b64_json: Buffer.from("second").toString("base64") }] };
        },
      },
    };

    await generateTheaterSceneImage({
      openai: openai as never,
      prompt: "Opening rainy room",
      orientation: "landscape",
      quality: "low",
      outputPath: firstOutput,
    });
    await generateTheaterSceneImage({
      openai: openai as never,
      prompt: "Same room, next emotional beat",
      orientation: "landscape",
      quality: "low",
      outputPath: secondOutput,
      previousImagePath: firstOutput,
    });

    assert.deepEqual(
      calls.map((call) => call.method),
      ["generate", "edit"],
    );
    assert.equal(calls[1].body.input_fidelity, undefined);
    assert.ok(calls[1].body.image);
    assert.match(String(calls[1].body.prompt), /noticeably different shot/i);
    assert.match(String(calls[1].body.prompt), /character movement/i);
    assert.match(String(calls[1].body.prompt), /camera angle/i);
    assert.equal((calls[1].body.image as File).type, "image/jpeg");
    assert.equal((calls[1].body.image as File).name, "scene-01.jpg");
    assert.equal(await fs.readFile(firstOutput, "utf8"), "first");
    assert.equal(await fs.readFile(secondOutput, "utf8"), "second");
  });

  it("keeps high-fidelity edits when a supported image model is configured", async () => {
    process.env.OPENAI_THEATER_IMAGE_MODEL = "gpt-image-1.5";
    tempRoot = await fs.mkdtemp(path.join(os.tmpdir(), "scenemaker-images-"));
    const firstOutput = path.join(tempRoot, "scene-01.jpg");
    const secondOutput = path.join(tempRoot, "scene-02.jpg");
    const calls: Array<{ method: string; body: Record<string, unknown> }> = [];
    const openai = {
      images: {
        generate: async (body: Record<string, unknown>) => {
          calls.push({ method: "generate", body });
          return { data: [{ b64_json: Buffer.from("first").toString("base64") }] };
        },
        edit: async (body: Record<string, unknown>) => {
          calls.push({ method: "edit", body });
          return { data: [{ b64_json: Buffer.from("second").toString("base64") }] };
        },
      },
    };

    await generateTheaterSceneImage({
      openai: openai as never,
      prompt: "Opening rainy room",
      orientation: "landscape",
      quality: "low",
      outputPath: firstOutput,
    });
    await generateTheaterSceneImage({
      openai: openai as never,
      prompt: "Same room, next emotional beat",
      orientation: "landscape",
      quality: "low",
      outputPath: secondOutput,
      previousImagePath: firstOutput,
    });

    assert.equal(calls[1].body.model, "gpt-image-1.5");
    assert.equal(calls[1].body.input_fidelity, "high");
  });
});
