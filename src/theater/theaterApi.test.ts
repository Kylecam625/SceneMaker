import assert from "node:assert/strict";
import { afterEach, describe, it } from "node:test";

import { startTheaterJobFromUpload, startTheaterJobFromUrl } from "./theaterApi";

const originalFetch = globalThis.fetch;

afterEach(() => {
  globalThis.fetch = originalFetch;
});

describe("theater API helpers", () => {
  it("includes Theater style in saved-generation requests", async () => {
    let capturedBody = "";
    globalThis.fetch = (async (_url: RequestInfo | URL, init?: RequestInit) => {
      capturedBody = String(init?.body || "");
      return Response.json({
        id: "job",
        title: "Styled",
        prompt: "",
        createdAt: "",
        updatedAt: "",
        status: "queued",
        stage: "Queued",
        progress: 0,
        orientation: "landscape",
        imageQuality: "low",
        theaterStyle: "anime",
        imageUrls: [],
        images: [],
      });
    }) as typeof fetch;

    await startTheaterJobFromUrl({
      audioUrl: "/media/generations/gen_test/audio.mp3",
      title: "Styled",
      orientation: "landscape",
      imageQuality: "low",
      theaterStyle: "anime",
      sceneCount: 7,
    });

    assert.equal(JSON.parse(capturedBody).theaterStyle, "anime");
    assert.equal(JSON.parse(capturedBody).sceneCount, 7);
  });

  it("includes Theater style in upload requests", async () => {
    let capturedBody: FormData | null = null;
    globalThis.fetch = (async (_url: RequestInfo | URL, init?: RequestInit) => {
      capturedBody = init?.body as FormData;
      return Response.json({
        id: "job",
        title: "Styled upload",
        prompt: "",
        createdAt: "",
        updatedAt: "",
        status: "queued",
        stage: "Queued",
        progress: 0,
        orientation: "portrait",
        imageQuality: "medium",
        theaterStyle: "watercolor",
        imageUrls: [],
        images: [],
      });
    }) as typeof fetch;

    await startTheaterJobFromUpload({
      audio: new File(["abc"], "audio.mp3", { type: "audio/mpeg" }),
      title: "Styled upload",
      orientation: "portrait",
      imageQuality: "medium",
      theaterStyle: "watercolor",
      sceneCount: 8,
    });

    assert.equal(capturedBody?.get("theaterStyle"), "watercolor");
    assert.equal(capturedBody?.get("sceneCount"), "8");
  });
});
