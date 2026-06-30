import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { parseLocalGenerationAudioUrl } from "./theater.js";

describe("theater source audio references", () => {
  it("parses saved generation audio URLs", () => {
    assert.deepEqual(parseLocalGenerationAudioUrl("/media/generations/gen_abc123/audio.mp3"), {
      id: "gen_abc123",
      fileName: "audio.mp3",
    });
    assert.deepEqual(parseLocalGenerationAudioUrl("/media/generations/gen_abc123/audio%20mix.wav?download=1"), {
      id: "gen_abc123",
      fileName: "audio mix.wav",
    });
  });

  it("rejects non-local or malformed audio references", () => {
    assert.equal(parseLocalGenerationAudioUrl("https://example.com/audio.mp3"), null);
    assert.equal(parseLocalGenerationAudioUrl("/media/generations/gen_abc123"), null);
    assert.equal(parseLocalGenerationAudioUrl("/media/generations/gen_abc123/audio%ZZ.mp3"), null);
  });
});
