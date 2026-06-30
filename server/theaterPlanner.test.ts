import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { buildStoryWindows, createTheaterScenePlan } from "./theaterPlanner.js";

describe("theater scene planner styles", () => {
  it("includes the selected style in fallback visual prompts", async () => {
    const plan = await createTheaterScenePlan({
      openai: {
        responses: {
          create: async () => {
            throw new Error("planner unavailable");
          },
        },
      } as never,
      title: "Rain room",
      seedPrompt: "A human and a tiny robot talk during a storm.",
      transcript: {
        text: "The rain falls while the robot asks if morning will come.",
        segments: [{ start: 0, end: 10, text: "The rain falls while the robot asks if morning will come." }],
      },
      duration: 10,
      orientation: "landscape",
      theaterStyle: "noir",
    });

    assert.match(plan.visual_bible, /Noir/i);
    assert.match(plan.scenes[0].prompt, /Noir/i);
    assert.match(plan.scenes[0].prompt, /lower-center caption-safe area/i);
  });

  it("asks the planner for expressive movement and visibly different shots", async () => {
    let requestBody: { input?: Array<{ role: string; content: string }> } | undefined;
    const planJson = JSON.stringify({
      visual_bible: "Consistent rainy kitchen with the same man and rat.",
      scenes: Array.from({ length: 5 }, (_, index) => ({
        index: index + 1,
        title: `Scene ${index + 1}`,
        summary: `Beat ${index + 1}`,
        prompt: `Beat ${index + 1} image prompt.`,
      })),
    });

    await createTheaterScenePlan({
      openai: {
        responses: {
          create: async (body: { input?: Array<{ role: string; content: string }> }) => {
            requestBody = body;
            return { output_text: planJson };
          },
        },
      } as never,
      title: "Kitchen chase",
      seedPrompt: "A man is chased through a kitchen by a tiny theatrical rat.",
      transcript: {
        text: "The man runs, crashes into pans, throws cheese, and screams as more rats arrive.",
        segments: [{ start: 0, end: 10, text: "The man runs, crashes into pans, throws cheese, and screams as more rats arrive." }],
      },
      duration: 10,
      orientation: "portrait",
      theaterStyle: "anime",
    });

    const plannerPrompt = requestBody?.input?.find((item) => item.role === "developer")?.content || "";
    assert.match(plannerPrompt, /meaningfully different shot/i);
    assert.match(plannerPrompt, /movement/i);
    assert.match(plannerPrompt, /camera angle/i);
  });

  it("builds the requested number of story windows", () => {
    const windows = buildStoryWindows(
      {
        text: "one two three four five six seven eight nine ten eleven twelve thirteen fourteen",
        segments: [],
      },
      70,
      7,
    );

    assert.equal(windows.length, 7);
    assert.deepEqual(
      windows.map((window) => window.index),
      [1, 2, 3, 4, 5, 6, 7],
    );
    assert.equal(windows[0].start, 0);
    assert.equal(windows[6].end, 70);
  });

  it("asks the planner for the selected number of scene prompts", async () => {
    let requestBody: { input?: Array<{ role: string; content: string }>; text?: { format?: { schema?: { properties?: { scenes?: { minItems?: number; maxItems?: number } } } } } } | undefined;
    const sceneCount = 7;
    const planJson = JSON.stringify({
      visual_bible: "Consistent rainy kitchen with the same man and rat.",
      scenes: Array.from({ length: sceneCount }, (_, index) => ({
        index: index + 1,
        title: `Scene ${index + 1}`,
        summary: `Beat ${index + 1}`,
        prompt: `Beat ${index + 1} image prompt.`,
      })),
    });

    const plan = await createTheaterScenePlan({
      openai: {
        responses: {
          create: async (body: typeof requestBody) => {
            requestBody = body;
            return { output_text: planJson };
          },
        },
      } as never,
      title: "Kitchen chase",
      seedPrompt: "A man is chased through a kitchen by a tiny theatrical rat.",
      transcript: {
        text: "The man runs, crashes into pans, throws cheese, and screams as more rats arrive.",
        segments: [{ start: 0, end: 10, text: "The man runs, crashes into pans, throws cheese, and screams as more rats arrive." }],
      },
      duration: 70,
      orientation: "portrait",
      theaterStyle: "anime",
      sceneCount,
    });

    const userPrompt = requestBody?.input?.find((item) => item.role === "user")?.content || "";
    const scenesSchema = requestBody?.text?.format?.schema?.properties?.scenes;
    assert.equal(plan.scenes.length, sceneCount);
    assert.equal(scenesSchema?.minItems, sceneCount);
    assert.equal(scenesSchema?.maxItems, sceneCount);
    assert.match(userPrompt, /Seven required time windows/i);
  });
});
