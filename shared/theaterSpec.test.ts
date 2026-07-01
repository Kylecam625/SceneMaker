import assert from "node:assert/strict";
import { describe, it } from "node:test";

import {
  DEFAULT_THEATER_SCENE_COUNT,
  DEFAULT_THEATER_STYLE,
  MAX_THEATER_SCENE_COUNT,
  MIN_THEATER_SCENE_COUNT,
  THEATER_STYLE_OPTIONS,
  THEATER_SCENE_COUNT_OPTIONS,
  normalizeTheaterSceneCount,
  normalizeTheaterStyle,
  theaterStyleById,
  theaterStylePrompt,
} from "./theaterSpec.js";

describe("Theater style spec", () => {
  it("defines the curated Theater style set", () => {
    assert.equal(DEFAULT_THEATER_STYLE, "cinematic_realism");
    assert.deepEqual(
      THEATER_STYLE_OPTIONS.map((style) => style.id),
      ["cinematic_realism", "anime", "graphic_novel", "clay_3d", "noir", "watercolor"],
    );
  });

  it("normalizes unknown or missing styles to the default", () => {
    assert.equal(normalizeTheaterStyle("anime"), "anime");
    assert.equal(normalizeTheaterStyle("not-real"), DEFAULT_THEATER_STYLE);
    assert.equal(normalizeTheaterStyle(null), DEFAULT_THEATER_STYLE);
  });

  it("returns label and prompt text for a style", () => {
    assert.equal(theaterStyleById("noir").label, "Noir");
    assert.match(theaterStylePrompt("watercolor"), /Watercolor/i);
  });

  it("defines and normalizes selectable Theater photo counts", () => {
    assert.equal(MIN_THEATER_SCENE_COUNT, 3);
    assert.equal(MAX_THEATER_SCENE_COUNT, 10);
    assert.equal(DEFAULT_THEATER_SCENE_COUNT, 5);
    assert.deepEqual(THEATER_SCENE_COUNT_OPTIONS, [3, 4, 5, 6, 7, 8, 9, 10]);
    assert.equal(normalizeTheaterSceneCount(3), 3);
    assert.equal(normalizeTheaterSceneCount("10"), 10);
    assert.equal(normalizeTheaterSceneCount(2), DEFAULT_THEATER_SCENE_COUNT);
    assert.equal(normalizeTheaterSceneCount(11), DEFAULT_THEATER_SCENE_COUNT);
    assert.equal(normalizeTheaterSceneCount("not-a-count"), DEFAULT_THEATER_SCENE_COUNT);
  });
});
