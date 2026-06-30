import OpenAI from "openai";
import type { TheaterOrientation } from "./theaterStore.js";
import type { WhisperSegment, WhisperVerboseJson } from "./theaterCaptions.js";
import {
  DEFAULT_THEATER_SCENE_COUNT,
  normalizeTheaterSceneCount,
  normalizeTheaterStyle,
  type TheaterSceneCount,
  theaterStyleById,
  theaterStylePrompt,
  type TheaterStyleId,
} from "../shared/theaterSpec.js";

export type StoryWindow = {
  index: number;
  start: number;
  end: number;
  text: string;
};

export type TheaterScene = {
  index: number;
  start: number;
  end: number;
  title: string;
  summary: string;
  prompt: string;
};

export type TheaterScenePlan = {
  visual_bible: string;
  scenes: TheaterScene[];
};

type CreateTheaterPlanInput = {
  openai: OpenAI;
  title: string;
  seedPrompt: string;
  transcript: WhisperVerboseJson;
  duration: number;
  orientation: TheaterOrientation;
  theaterStyle?: TheaterStyleId;
  sceneCount?: unknown;
};

export function buildTheaterPlanResponseFormat(sceneCountInput: unknown = DEFAULT_THEATER_SCENE_COUNT) {
  const sceneCount = normalizeTheaterSceneCount(sceneCountInput);
  return {
  type: "json_schema",
  name: "theater_scene_plan",
  strict: true,
  schema: {
    type: "object",
    additionalProperties: false,
    properties: {
      visual_bible: { type: "string", maxLength: 1200 },
      scenes: {
        type: "array",
        minItems: sceneCount,
        maxItems: sceneCount,
        items: {
          type: "object",
          additionalProperties: false,
          properties: {
            index: { type: "number", minimum: 1, maximum: sceneCount },
            title: { type: "string", maxLength: 80 },
            summary: { type: "string", maxLength: 220 },
            prompt: { type: "string", maxLength: 1500 },
          },
          required: ["index", "title", "summary", "prompt"],
        },
      },
    },
    required: ["visual_bible", "scenes"],
  },
} as const;
}

export const theaterPlanResponseFormat = buildTheaterPlanResponseFormat();

function theaterPlannerDeveloperPrompt(sceneCount: TheaterSceneCount) {
  return `
You are SceneMaker Theater Mode's visual director. Convert an audio transcript into exactly ${sceneCount} coherent image prompts for a slideshow video.

Rules:
- Return only valid JSON that matches the schema.
- Use the provided ${sceneCount} time windows as the story flow. Scene 1 is the opening. Scene ${sceneCount} is the ending.
- Keep recurring characters, environment, lighting, genre, and art direction visually consistent in every prompt.
- Build one shared visual_bible that every image prompt can reuse.
- Honor the selected image style exactly and keep it consistent across all ${sceneCount} scenes.
- Each scene prompt must describe a single cinematic still image.
- Make every scene a meaningfully different shot from the previous one: change blocking, character movement, camera angle, camera distance, foreground/background, pose, prop interaction, and emotional intensity.
- Show visible motion cues and story progression. Characters should run, turn, reach, collide, react, hide, reveal, or move through the space when the audio beat supports it.
- Do not repeat the same composition with only small facial or lighting changes. Keep identity and art direction consistent, but let the action and staging evolve boldly.
- Never ask for text, subtitles, labels, UI, logos, watermarks, speech bubbles, captions, or readable words inside the image.
- Avoid overcomplicated compositions. Prefer one strong visual moment per scene.
- Match the requested aspect ratio. Compose safely for captions near the lower center; keep important faces above the lower caption area.
- Do not mention OpenAI, APIs, timestamps, or implementation details inside image prompts.
`.trim();
}

export async function createTheaterScenePlan(input: CreateTheaterPlanInput): Promise<TheaterScenePlan> {
  const sceneCount = normalizeTheaterSceneCount(input.sceneCount);
  const windows = buildStoryWindows(input.transcript, input.duration, sceneCount);
  const model = process.env.OPENAI_THEATER_PLANNER_MODEL || process.env.OPENAI_MODEL || "gpt-5.5";
  const aspect = input.orientation === "portrait" ? "9:16 portrait" : "16:9 landscape";
  const theaterStyle = normalizeTheaterStyle(input.theaterStyle);
  const style = theaterStyleById(theaterStyle);

  const userContent = [
    `Title: ${input.title || "Untitled"}`,
    `Aspect ratio: ${aspect}`,
    `Selected image style: ${style.label}\n${style.prompt}`,
    `Original Seed Audio prompt or source note:\n${truncate(input.seedPrompt, 1800) || "No source prompt provided."}`,
    `Transcript:\n${truncate(input.transcript.text || windows.map((window) => window.text).join(" "), 3800)}`,
    `${capitalize(numberWord(sceneCount))} required time windows:\n${windows
      .map((window) => `${window.index}. ${formatSeconds(window.start)}-${formatSeconds(window.end)}: ${truncate(window.text, 650) || "Ambient or nonverbal moment."}`)
      .join("\n")}`,
  ].join("\n\n");

  try {
    const response = await input.openai.responses.create({
      model,
      input: [
        { role: "developer", content: theaterPlannerDeveloperPrompt(sceneCount) },
        { role: "user", content: userContent },
      ],
      text: {
        format: buildTheaterPlanResponseFormat(sceneCount),
        verbosity: "low",
      },
    });

    const parsed = JSON.parse(response.output_text) as TheaterScenePlan;
    return normalizeScenePlan(parsed, windows, input.orientation, theaterStyle);
  } catch {
    return fallbackScenePlan(input.title, input.seedPrompt, windows, input.orientation, theaterStyle);
  }
}

export function buildStoryWindows(
  transcript: WhisperVerboseJson,
  duration: number,
  sceneCountInput: unknown = DEFAULT_THEATER_SCENE_COUNT,
): StoryWindow[] {
  const sceneCount = normalizeTheaterSceneCount(sceneCountInput);
  const safeDuration = Math.max(1, Number.isFinite(duration) ? duration : transcript.duration || 1);
  const segments = Array.isArray(transcript.segments)
    ? transcript.segments
        .map((segment) => ({
          start: Number(segment.start),
          end: Number(segment.end),
          text: String(segment.text || "").trim(),
        }))
        .filter((segment) => segment.text && Number.isFinite(segment.start) && Number.isFinite(segment.end))
    : [];

  const windows: StoryWindow[] = [];
  for (let index = 0; index < sceneCount; index += 1) {
    const start = (safeDuration / sceneCount) * index;
    const end = index === sceneCount - 1 ? safeDuration : (safeDuration / sceneCount) * (index + 1);
    const text = textForWindow(segments, transcript.text || "", start, end, index, sceneCount);
    windows.push({ index: index + 1, start, end, text });
  }
  return windows;
}

export function imageSizeForOrientation(orientation: TheaterOrientation) {
  return orientation === "portrait" ? "1152x2048" : "2048x1152";
}

function normalizeScenePlan(
  plan: TheaterScenePlan,
  windows: StoryWindow[],
  orientation: TheaterOrientation,
  theaterStyle: TheaterStyleId,
): TheaterScenePlan {
  const fallback = fallbackScenePlan("Theater Export", "", windows, orientation, theaterStyle);
  const visualBible = mergeStyleIntoVisualBible(cleanPrompt(plan.visual_bible), theaterStyle) || fallback.visual_bible;
  const scenes = Array.from({ length: windows.length }, (_, index) => {
    const window = windows[index];
    const supplied = Array.isArray(plan.scenes) ? plan.scenes.find((scene) => Number(scene.index) === index + 1) || plan.scenes[index] : null;
    const base = supplied || fallback.scenes[index];
    return {
      index: index + 1,
      start: window.start,
      end: window.end,
      title: truncate(cleanPrompt(base.title), 80) || `Scene ${index + 1}`,
      summary: truncate(cleanPrompt(base.summary), 220) || window.text || fallback.scenes[index].summary,
      prompt: buildImagePrompt(visualBible, cleanPrompt(base.prompt) || fallback.scenes[index].prompt, orientation, theaterStyle),
    };
  });

  return { visual_bible: visualBible, scenes };
}

function fallbackScenePlan(
  title: string,
  seedPrompt: string,
  windows: StoryWindow[],
  orientation: TheaterOrientation,
  theaterStyle: TheaterStyleId,
): TheaterScenePlan {
  const aspect = orientation === "portrait" ? "vertical 9:16 cinematic composition" : "wide 16:9 cinematic composition";
  const style = theaterStyleById(theaterStyle);
  const visualBible = [
    `${style.label} stills for ${title || "an audio story"}.`,
    style.prompt,
    `${aspect}, atmospheric lighting, expressive characters, cohesive color palette, soft depth of field, dramatic but clean composition.`,
    "Each scene should feel like a new story beat: noticeably different blocking, camera angle, character movement, pose, prop interaction, and emotional intensity while preserving the same characters and world.",
    "No text, no subtitles, no logos, no watermarks, no speech bubbles. Leave lower-center negative space for captions.",
    seedPrompt ? `Story style hint: ${truncate(seedPrompt.replace(/\s+/g, " "), 280)}` : "Story style hint: emotional audio drama with clear visual storytelling.",
  ].join(" ");

  return {
    visual_bible: visualBible,
    scenes: windows.map((window) => {
      const summary = window.text || `Story beat ${window.index}`;
      return {
        index: window.index,
        start: window.start,
        end: window.end,
        title: `Scene ${window.index}`,
        summary: truncate(summary, 220),
        prompt: buildImagePrompt(
          visualBible,
          `Scene ${window.index}: ${truncate(summary, 700)}. Capture the clearest emotional or action moment from this beat as a single polished cinematic still.`,
          orientation,
          theaterStyle,
        ),
      };
    }),
  };
}

function buildImagePrompt(
  visualBible: string,
  scenePrompt: string,
  orientation: TheaterOrientation,
  theaterStyle: TheaterStyleId,
) {
  const aspect = orientation === "portrait" ? "9:16 portrait" : "16:9 landscape";
  return truncate(
    [
      theaterStylePrompt(theaterStyle),
      visualBible,
      `Aspect ratio/composition: ${aspect}. Keep important faces and action away from the lower-center caption-safe area.`,
      scenePrompt,
      "Make this frame visibly different from adjacent scenes: vary movement, pose, camera angle, camera distance, blocking, foreground/background, and prop interaction while keeping recurring identities and style consistent.",
      "Single still image. No readable text, captions, logos, watermarks, subtitles, UI, or speech bubbles.",
    ].join("\n\n"),
    2800,
  );
}

function mergeStyleIntoVisualBible(visualBible: string, theaterStyle: TheaterStyleId) {
  const style = theaterStyleById(theaterStyle);
  return [style.prompt, visualBible].filter(Boolean).join(" ");
}

function textForWindow(segments: WhisperSegment[], fullText: string, start: number, end: number, index: number, sceneCount: number) {
  const overlapping = segments
    .filter((segment) => segment.end >= start && segment.start <= end)
    .map((segment) => segment.text)
    .join(" ")
    .replace(/\s+/g, " ")
    .trim();

  if (overlapping) return overlapping;

  const words = fullText.split(/\s+/).filter(Boolean);
  if (!words.length) return "";
  const chunk = Math.ceil(words.length / sceneCount);
  return words.slice(index * chunk, (index + 1) * chunk).join(" ");
}

function cleanPrompt(value: unknown) {
  return String(value || "")
    .replace(/[\r\t]+/g, " ")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

function truncate(value: string, maxLength: number) {
  return value.length > maxLength ? `${value.slice(0, maxLength - 1).trim()}…` : value;
}

function formatSeconds(seconds: number) {
  return `${Math.max(0, seconds).toFixed(1)}s`;
}

function numberWord(value: number) {
  return ["zero", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten"][value] || String(value);
}

function capitalize(value: string) {
  return value ? `${value.charAt(0).toUpperCase()}${value.slice(1)}` : value;
}
