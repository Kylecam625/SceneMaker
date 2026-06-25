import type { CoachMessage } from "../types";
import { createId } from "./format";

export function createInitialCoachMessages(): CoachMessage[] {
  return [
    {
      id: createId("coach"),
      role: "assistant",
      createdAt: new Date().toISOString(),
      content: "Tell me the scene you want. I can chat through ideas, then make a polished Seed Audio prompt when you ask.",
    },
  ];
}
