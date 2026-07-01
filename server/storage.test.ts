import assert from "node:assert/strict";
import { mkdtemp, readFile, rm, stat } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { afterEach, describe, it } from "node:test";

import {
  deleteGeneration,
  ensureDataDirs,
  listGenerations,
  readGenerationIndex,
  saveGenerationAudioFromUrl,
  saveReferenceFile,
} from "./storage.js";

const originalFetch = globalThis.fetch;
const tempDirs: string[] = [];

async function useTempDataDir() {
  const dataDir = await mkdtemp(path.join(os.tmpdir(), "scenemaker-storage-"));
  tempDirs.push(dataDir);
  process.env.SCENEMAKER_DATA_DIR = dataDir;
  return dataDir;
}

afterEach(async () => {
  globalThis.fetch = originalFetch;
  delete process.env.SCENEMAKER_DATA_DIR;
  await Promise.all(tempDirs.splice(0).map((dir) => rm(dir, { recursive: true, force: true })));
});

describe("local generation storage", () => {
  it("creates local data directories and an empty generation index", async () => {
    const dataDir = await useTempDataDir();

    await ensureDataDirs();

    assert.ok((await stat(path.join(dataDir, "generations"))).isDirectory());
    assert.ok((await stat(path.join(dataDir, "references"))).isDirectory());
    assert.deepEqual(await readGenerationIndex(), []);
  });

  it("downloads generated audio, writes metadata files, and lists the local generation", async () => {
    const dataDir = await useTempDataDir();
    const audioBytes = new Uint8Array([1, 2, 3, 4]);
    globalThis.fetch = async () =>
      new Response(audioBytes, {
        headers: { "content-type": "audio/mpeg" },
      });

    const generation = await saveGenerationAudioFromUrl("https://fal.example/audio", {
      title: "Rain Store Mystery",
      prompt: "Create an English suspense scene.",
      settings: {
        prompt: "Create an English suspense scene.",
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
      request: {
        prompt: "Create an English suspense scene.",
        output_format: "mp3",
        sample_rate: 24000,
        speed: 1,
        volume: 1,
        pitch: 0,
      },
      requestId: "req_123",
      logs: ["queued"],
      audioMetadata: {
        sample_rate: 24000,
        channels: 2,
        bitrate: 128000,
      },
    });

    const generationDir = path.join(dataDir, "generations", generation.id);
    assert.equal(await readFile(path.join(generationDir, "audio.mp3"), "hex"), "01020304");
    assert.equal(await readFile(path.join(generationDir, "prompt.txt"), "utf8"), "Create an English suspense scene.");
    assert.deepEqual(JSON.parse(await readFile(path.join(generationDir, "logs.json"), "utf8")), ["queued"]);
    assert.match(generation.audio.url, new RegExp(`/media/generations/${generation.id}/audio\\.mp3$`));
    assert.equal(generation.audio.downloadUrl, `/api/generations/${generation.id}/download`);
    assert.equal(generation.audio.fileSize, audioBytes.byteLength);
    assert.equal(generation.audio.file_size, audioBytes.byteLength);
    assert.equal(generation.audio.contentType, "audio/mpeg");

    assert.deepEqual((await listGenerations()).map((entry) => entry.id), [generation.id]);
    assert.deepEqual((await readGenerationIndex()).map((entry) => entry.id), [generation.id]);
  });

  it("deletes a local generation and removes it from the index", async () => {
    await useTempDataDir();
    globalThis.fetch = async () => new Response(new Uint8Array([1]), { headers: { "content-type": "audio/wav" } });
    const generation = await saveGenerationAudioFromUrl("https://fal.example/audio.wav", {
      title: "Delete Me",
      prompt: "Create an English tone.",
      settings: {
        prompt: "Create an English tone.",
        voice: "",
        referenceMode: "none",
        audioUrls: ["", "", ""],
        imageUrl: "",
        outputFormat: "wav",
        sampleRate: 24000,
        speed: 1,
        volume: 1,
        pitch: 0,
      },
      request: {
        prompt: "Create an English tone.",
        output_format: "wav",
        sample_rate: 24000,
        speed: 1,
        volume: 1,
        pitch: 0,
      },
      logs: [],
    });

    assert.equal(await deleteGeneration(generation.id), true);
    assert.deepEqual(await listGenerations(), []);
    assert.equal(await deleteGeneration(generation.id), false);
  });

  it("copies uploaded reference files into the local data folder", async () => {
    const dataDir = await useTempDataDir();

    const reference = await saveReferenceFile({
      kind: "audio",
      originalName: "voice.wav",
      contentType: "audio/wav",
      buffer: Buffer.from([9, 8, 7]),
      remoteUrl: "https://fal.example/reference.wav",
    });

    const referenceDir = path.join(dataDir, "references", reference.id);
    assert.equal(await readFile(path.join(referenceDir, "original.wav"), "hex"), "090807");
    const meta = JSON.parse(await readFile(path.join(referenceDir, "meta.json"), "utf8"));
    assert.equal(meta.kind, "audio");
    assert.equal(meta.originalName, "voice.wav");
    assert.equal(meta.remoteUrl, "https://fal.example/reference.wav");
  });
});
