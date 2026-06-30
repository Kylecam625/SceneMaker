import assert from "node:assert/strict";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { afterEach, describe, it } from "node:test";
import {
  DEFAULT_THEATER_SCENE_COUNT,
  DEFAULT_THEATER_STYLE,
  assertSafeImageIndex,
  createTheaterJob,
  listTheaterJobs,
  publicTheaterJob,
  updateTheaterJob,
} from "./theaterStore.js";

let tempRoot = "";

async function useTempTheaterRoot() {
  tempRoot = await fs.mkdtemp(path.join(os.tmpdir(), "scenemaker-theater-"));
  process.env.THEATER_DATA_DIR = tempRoot;
  return tempRoot;
}

afterEach(async () => {
  delete process.env.THEATER_DATA_DIR;
  if (tempRoot) await fs.rm(tempRoot, { recursive: true, force: true });
  tempRoot = "";
});

describe("theater job storage", () => {
  it("persists jobs and returns newest first", async () => {
    await useTempTheaterRoot();

    const first = await createTheaterJob({
      title: "First export",
      orientation: "landscape",
      imageQuality: "low",
    });
    const second = await createTheaterJob({
      title: "Second export",
      orientation: "portrait",
      imageQuality: "medium",
    });

    const jobs = await listTheaterJobs();

    assert.deepEqual(
      jobs.map((job) => job.id),
      [second.id, first.id],
    );
  });

  it("normalizes and serializes Theater photo style", async () => {
    await useTempTheaterRoot();

    const defaultJob = await createTheaterJob({
      title: "Default style",
      orientation: "landscape",
      imageQuality: "low",
    });
    const styledJob = await createTheaterJob({
      title: "Styled export",
      orientation: "portrait",
      imageQuality: "medium",
      theaterStyle: "anime",
    });
    const invalidStyleJob = await createTheaterJob({
      title: "Invalid style",
      orientation: "portrait",
      imageQuality: "medium",
      theaterStyle: "not-real",
    });

    assert.equal(defaultJob.theaterStyle, DEFAULT_THEATER_STYLE);
    assert.equal(styledJob.theaterStyle, "anime");
    assert.equal(invalidStyleJob.theaterStyle, DEFAULT_THEATER_STYLE);
    assert.equal(publicTheaterJob(styledJob).theaterStyle, "anime");
    assert.equal(publicTheaterJob({ ...styledJob, theaterStyle: undefined }).theaterStyle, DEFAULT_THEATER_STYLE);
  });

  it("normalizes and serializes Theater photo count", async () => {
    await useTempTheaterRoot();

    const defaultJob = await createTheaterJob({
      title: "Default count",
      orientation: "landscape",
      imageQuality: "low",
    });
    const countedJob = await createTheaterJob({
      title: "Seven photos",
      orientation: "portrait",
      imageQuality: "medium",
      sceneCount: 7,
    });
    const invalidCountJob = await createTheaterJob({
      title: "Too many photos",
      orientation: "portrait",
      imageQuality: "medium",
      sceneCount: 12,
    });

    assert.equal(defaultJob.sceneCount, DEFAULT_THEATER_SCENE_COUNT);
    assert.equal(countedJob.sceneCount, 7);
    assert.equal(invalidCountJob.sceneCount, DEFAULT_THEATER_SCENE_COUNT);
    assert.equal(publicTheaterJob(countedJob).sceneCount, 7);
    assert.equal(publicTheaterJob({ ...countedJob, sceneCount: undefined }).sceneCount, DEFAULT_THEATER_SCENE_COUNT);
  });

  it("allows safe image indexes up to the maximum Theater photo count", () => {
    assert.doesNotThrow(() => assertSafeImageIndex(10));
    assert.throws(() => assertSafeImageIndex(11), /Invalid theater image index/);
  });

  it("serializes public jobs without local filesystem paths", async () => {
    await useTempTheaterRoot();
    const job = await createTheaterJob({
      title: "Public export",
      prompt: "A rainy storefront monologue",
      orientation: "landscape",
      imageQuality: "low",
    });
    const updated = await updateTheaterJob(job.id, {
      videoPath: path.join(tempRoot, job.id, "theater.mp4"),
      sourceAudioPath: path.join(tempRoot, job.id, "source-audio.mp3"),
      transcriptPath: path.join(tempRoot, job.id, "transcript.json"),
      images: [
        {
          index: 1,
          path: path.join(tempRoot, job.id, "images", "scene-01.jpg"),
          prompt: "Noir storefront in rain",
          start: 0,
          end: 4,
        },
      ],
    });

    const publicJob = publicTheaterJob(updated);
    const serialized = JSON.stringify(publicJob);

    assert.equal(publicJob.videoUrl, `/api/theater/jobs/${job.id}/video`);
    assert.deepEqual(publicJob.imageUrls, [`/api/theater/jobs/${job.id}/image/1`]);
    assert.equal(publicJob.images[0].url, `/api/theater/jobs/${job.id}/image/1`);
    assert.equal(serialized.includes(tempRoot), false);
    assert.equal(serialized.includes("source-audio.mp3"), false);
  });
});
