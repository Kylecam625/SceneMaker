import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { buildAssSubtitles, buildCaptionCues, normalizeWhisperWords } from "./theaterCaptions.js";

describe("theater captions", () => {
  it("normalizes words and drops invalid Whisper entries", () => {
    const words = normalizeWhisperWords({
      words: [
        { word: " Hello ", start: 0, end: 0.4 },
        { word: "", start: 0.5, end: 0.8 },
        { word: "world", start: 0.8, end: 0.7 },
        { word: "again", start: 0.5, end: 0.9 },
      ],
    });

    assert.deepEqual(words, [
      { word: "Hello", start: 0, end: 0.4 },
      { word: "again", start: 0.5, end: 0.9 },
    ]);
  });

  it("builds readable phrase cues with punctuation and pause breaks", () => {
    const cues = buildCaptionCues([
      { word: "Lights", start: 0, end: 0.2 },
      { word: "down,", start: 0.25, end: 0.55 },
      { word: "Kyle.", start: 0.6, end: 0.95 },
      { word: "Listen", start: 1.55, end: 1.9 },
      { word: "closely", start: 1.95, end: 2.35 },
      { word: "now", start: 2.4, end: 2.7 },
    ]);

    assert.equal(cues.length, 2);
    assert.equal(cues[0].text, "Lights down, Kyle.");
    assert.equal(cues[1].text, "Listen closely now");
    assert.ok(cues[0].end < cues[1].start);
  });

  it("emits ASS subtitles with karaoke timing and script dimensions", () => {
    const ass = buildAssSubtitles(
      [
        {
          start: 0,
          end: 1.2,
          text: "Lights down",
          words: [
            { word: "Lights", start: 0, end: 0.5 },
            { word: "down", start: 0.55, end: 1.2 },
          ],
        },
      ],
      { width: 1920, height: 1080 },
    );

    assert.match(ass, /PlayResX: 1920/);
    assert.match(ass, /PlayResY: 1080/);
    assert.match(ass, /Style: Caption/);
    assert.match(ass, /Dialogue: 0,0:00:00\.00,0:00:01\.20/);
    assert.match(ass, /\\kf50\}Lights/);
  });
});
