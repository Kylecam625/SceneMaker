import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { libraryEmptyMessage } from "./LibraryPanel";

describe("LibraryPanel helpers", () => {
  it("distinguishes a filtered empty library from a truly empty library", () => {
    assert.deepEqual(libraryEmptyMessage(0, ""), {
      title: "No saved generations yet",
      detail: "Generate audio once and it will persist here from local disk.",
    });

    assert.deepEqual(libraryEmptyMessage(3, "rain"), {
      title: "No matching generations",
      detail: "Try a different search term.",
    });
  });
});
