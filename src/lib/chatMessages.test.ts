import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { createInitialCoachMessages } from "./chatMessages";

describe("chat message helpers", () => {
  it("creates a fresh one-message chat for reset", () => {
    const messages = createInitialCoachMessages();

    assert.equal(messages.length, 1);
    assert.equal(messages[0].role, "assistant");
    assert.match(messages[0].content, /Tell me the scene/);
    assert.equal(messages[0].directorOutput, undefined);
  });

  it("creates new message ids on each reset", () => {
    const first = createInitialCoachMessages();
    const second = createInitialCoachMessages();

    assert.notEqual(first[0].id, second[0].id);
  });
});
