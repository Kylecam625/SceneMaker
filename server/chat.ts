import type OpenAI from "openai";

import {
  DEFAULT_OUTPUT_FORMAT,
  DEFAULT_SAMPLE_RATE,
  SEED_AUDIO_PROMPT_MAX_CHARACTERS,
  SUPPORTED_OUTPUT_FORMATS,
  SUPPORTED_OUTPUT_FORMAT_SET,
  SUPPORTED_SAMPLE_RATES,
  SUPPORTED_SAMPLE_RATE_SET,
  SUPPORTED_SEED_AUDIO_VOICE_SET,
  type OutputFormat,
} from "../shared/seedAudioSpec.js";
import type { SeedAudioGenerateBody } from "./seedAudio.js";
import { validateSeedAudioDraft, type SeedAudioDraftValidation } from "./seedAudioValidation.js";

type ChatHistoryEntry = { role: "user" | "assistant"; content: string };

export type ChatRequest = {
  message?: string;
  currentDraft?: SeedAudioDraft | null;
  currentPrompt?: string;
  settings?: SeedAudioGenerateBody;
  imageReferenceSummary?: string;
  history?: ChatHistoryEntry[];
};

export type ChatDraftSettings = {
  voice: string | null;
  output_format: OutputFormat;
  sample_rate: number;
  speed: number;
  volume: number;
  pitch: number;
};

export type SeedAudioDraft = {
  title: string;
  seed_prompt: string;
  settings: ChatDraftSettings;
  validation: SeedAudioDraftValidation;
};

export type ChatResponse = {
  reply: string;
  mode: "chat" | "clarify" | "draft" | "revision";
  draft: SeedAudioDraft | null;
};

type CreateChatOptions = {
  model: string;
  serviceTier?: "auto" | "default" | "flex" | "scale" | "priority";
};

const modes = new Set(["chat", "clarify", "draft", "revision"]);
const maxChatToolRounds = 4;
const imageReferenceSummaryCache = new Map<string, string>();

const fallbackImageReferenceSummary =
  "An uploaded image reference is attached; use it as the visual anchor for the character voice, attitude, and scene mood.";

export const chatDeveloperPrompt = `
You are SceneMaker's Seed Audio chat assistant.

Talk naturally and briefly. Help the user shape an audio scene through normal conversation.
Do not generate a full prompt until the user asks for one, asks to revise an existing draft, or clearly wants a finished Seed Audio prompt.

When generating a prompt:
- Write a complete Seed Audio prompt, not an outline.
- Include exact dialogue/script when speech is involved.
- Keep the final Seed prompt under 1,900 characters when possible and never over 2,048.
- Use SETTING, VOICES, MIX, SCRIPT, and ENDING only when useful.
- Do not include unsupported Seed Audio fields like seed, negative prompt, guidance scale, stems, or duration API parameters.
- Do not speak headings, speaker labels, or bracketed directions.
- Use @Audio1, @Audio2, and @Audio3 only when uploaded audio references exist.
- Never use @Image syntax.
- When an image reference exists, use the image_reference_summary to guide the voice, attitude, and scene mood.
- For image references, include at most one short natural sentence that the uploaded reference image should guide the scene or vocal identity.
- Do not include image URLs, media URLs, or hidden app metadata in the Seed Audio prompt.
- Keep speed, volume, and pitch neutral unless the user asks for a global change.
- If a prompt is ready, call validate_seed_audio_draft before returning the final draft.

Return only the strict JSON response requested by the app.
`.trim();

export const validateSeedAudioDraftTool = {
  type: "function",
  name: "validate_seed_audio_draft",
  description: "Validate a Seed Audio prompt and settings against this app's model constraints before showing it to the user.",
  strict: true,
  parameters: {
    type: "object",
    additionalProperties: false,
    properties: {
      seed_prompt: { type: "string" },
      settings: {
        type: "object",
        additionalProperties: false,
        properties: {
          voice: { anyOf: [{ type: "string" }, { type: "null" }] },
          output_format: { type: "string", enum: SUPPORTED_OUTPUT_FORMATS },
          sample_rate: { type: "number", enum: SUPPORTED_SAMPLE_RATES },
          speed: { type: "number", minimum: 0.5, maximum: 2 },
          volume: { type: "number", minimum: 0.5, maximum: 2 },
          pitch: { type: "number", minimum: -12, maximum: 12 },
        },
        required: ["voice", "output_format", "sample_rate", "speed", "volume", "pitch"],
      },
    },
    required: ["seed_prompt", "settings"],
  },
} as const;

export const chatResponseFormat = {
  type: "json_schema",
  name: "scenemaker_chat_response",
  strict: true,
  schema: {
    type: "object",
    additionalProperties: false,
    properties: {
      reply: { type: "string", maxLength: 600 },
      mode: { type: "string", enum: ["chat", "clarify", "draft", "revision"] },
      draft: {
        anyOf: [
          { type: "null" },
          {
            type: "object",
            additionalProperties: false,
            properties: {
              title: { type: "string", maxLength: 80 },
              seed_prompt: { type: "string", maxLength: SEED_AUDIO_PROMPT_MAX_CHARACTERS },
              settings: {
                type: "object",
                additionalProperties: false,
                properties: {
                  voice: { anyOf: [{ type: "string" }, { type: "null" }] },
                  output_format: { type: "string", enum: SUPPORTED_OUTPUT_FORMATS },
                  sample_rate: { type: "number", enum: SUPPORTED_SAMPLE_RATES },
                  speed: { type: "number", minimum: 0.5, maximum: 2 },
                  volume: { type: "number", minimum: 0.5, maximum: 2 },
                  pitch: { type: "number", minimum: -12, maximum: 12 },
                },
                required: ["voice", "output_format", "sample_rate", "speed", "volume", "pitch"],
              },
              validation: {
                type: "object",
                additionalProperties: false,
                properties: {
                  ok: { type: "boolean" },
                  character_count: { type: "number" },
                  max_characters: { type: "number" },
                  warnings: { type: "array", items: { type: "string" } },
                  errors: { type: "array", items: { type: "string" } },
                },
                required: ["ok", "character_count", "max_characters", "warnings", "errors"],
              },
            },
            required: ["title", "seed_prompt", "settings", "validation"],
          },
        ],
      },
    },
    required: ["reply", "mode", "draft"],
  },
} as const;

function cleanText(value: unknown, fallback = "") {
  const text = typeof value === "string" ? value.trim() : "";
  return text || fallback;
}

function compactText(value: unknown, maxLength: number) {
  return cleanText(value)
    .replace(/\s+/g, " ")
    .slice(0, maxLength)
    .trim();
}

function clamp(value: unknown, fallback: number, min: number, max: number) {
  const parsed = Number(value);
  if (!Number.isFinite(parsed)) return fallback;
  return Math.min(max, Math.max(min, parsed));
}

function normalizeDraftSettings(value: Record<string, unknown> | undefined): ChatDraftSettings {
  const voice = typeof value?.voice === "string" && SUPPORTED_SEED_AUDIO_VOICE_SET.has(value.voice) ? value.voice : null;
  const requestedOutputFormat = value?.output_format;
  const outputFormat =
    requestedOutputFormat && SUPPORTED_OUTPUT_FORMAT_SET.has(requestedOutputFormat as OutputFormat)
      ? (requestedOutputFormat as OutputFormat)
      : DEFAULT_OUTPUT_FORMAT;
  const sampleRate = SUPPORTED_SAMPLE_RATE_SET.has(Number(value?.sample_rate))
    ? Number(value?.sample_rate)
    : DEFAULT_SAMPLE_RATE;

  return {
    voice,
    output_format: outputFormat,
    sample_rate: sampleRate,
    speed: Number(clamp(value?.speed, 1, 0.5, 2).toFixed(2)),
    volume: Number(clamp(value?.volume, 1, 0.5, 2).toFixed(2)),
    pitch: Math.round(clamp(value?.pitch, 0, -12, 12)),
  };
}

function validationSettings(appSettings: SeedAudioGenerateBody | undefined, draftSettings: Record<string, unknown>) {
  return {
    referenceMode: appSettings?.referenceMode || "none",
    audioUrls: appSettings?.audioUrls || [],
    imageUrl: appSettings?.imageUrl || "",
    ...draftSettings,
  };
}

function activeImageReferenceUrl(settings: SeedAudioGenerateBody | undefined) {
  if (settings?.referenceMode !== "image") return "";
  return cleanText(settings.imageUrl);
}

export function clearImageReferenceSummaryCacheForTests() {
  imageReferenceSummaryCache.clear();
}

export async function withImageReferenceSummary(
  openai: OpenAI,
  request: ChatRequest,
  options: CreateChatOptions,
): Promise<ChatRequest> {
  const imageUrl = activeImageReferenceUrl(request.settings);
  if (!imageUrl || request.imageReferenceSummary) return request;

  const cached = imageReferenceSummaryCache.get(imageUrl);
  if (cached) {
    return { ...request, imageReferenceSummary: cached };
  }

  try {
    const response = await openai.responses.create({
      model: options.model,
      ...(options.serviceTier ? { service_tier: options.serviceTier } : {}),
      input: [
        {
          role: "developer",
          content:
            "You summarize uploaded visual references for an audio prompt builder. Return one concise paragraph, 1-3 sentences, focused on visible character, mood, style, setting, and vocal attitude. Do not identify private people or add URLs.",
        },
        {
          role: "user",
          content: [
            {
              type: "input_text",
              text: "Summarize this image only as useful guidance for creating an audio scene and voice direction.",
            },
            {
              type: "input_image",
              image_url: imageUrl,
              detail: "low",
            },
          ],
        },
      ],
      text: {
        verbosity: "low" as const,
      },
      max_output_tokens: 180,
    } as never);

    const summary = compactText((response as { output_text?: unknown }).output_text, 420);
    if (summary) {
      imageReferenceSummaryCache.set(imageUrl, summary);
      return { ...request, imageReferenceSummary: summary };
    }
  } catch {
    // The chat still works if OpenAI cannot read the image URL.
  }

  return { ...request, imageReferenceSummary: fallbackImageReferenceSummary };
}

export function normalizeChatResponse(outputText: string, appSettings: SeedAudioGenerateBody = {}): ChatResponse {
  let parsed: Record<string, unknown>;
  try {
    parsed = JSON.parse(outputText) as Record<string, unknown>;
  } catch {
    throw new Error("Chat response was not valid JSON.");
  }

  const reply = cleanText(parsed.reply, "Tell me what kind of audio scene you want.");
  const parsedMode = cleanText(parsed.mode, "chat");
  const mode = modes.has(parsedMode) ? (parsedMode as ChatResponse["mode"]) : "chat";
  const draftValue = parsed.draft;

  if (!draftValue || typeof draftValue !== "object") {
    return { reply, mode: mode === "draft" || mode === "revision" ? "chat" : mode, draft: null };
  }

  const draftRecord = draftValue as Record<string, unknown>;
  const draftSettingsRecord =
    draftRecord.settings && typeof draftRecord.settings === "object" ? (draftRecord.settings as Record<string, unknown>) : {};
  const seedPrompt = cleanText(draftRecord.seed_prompt);
  const validation = validateSeedAudioDraft(seedPrompt, validationSettings(appSettings, draftSettingsRecord));

  if (!validation.ok) {
    return {
      reply: `I need to adjust that prompt before it is ready: ${validation.errors.join(" ")}`,
      mode: "clarify",
      draft: null,
    };
  }

  return {
    reply,
    mode: mode === "chat" || mode === "clarify" ? "draft" : mode,
    draft: {
      title: cleanText(draftRecord.title, "Seed Audio draft").slice(0, 80),
      seed_prompt: validation.normalizedPrompt,
      settings: normalizeDraftSettings(draftSettingsRecord),
      validation,
    },
  };
}

export function buildChatMessages(request: ChatRequest) {
  const history = (request.history || []).slice(-10);
  const settings = request.settings || {};
  const imageReferenceActive = Boolean(activeImageReferenceUrl(settings));
  const currentDraft = request.currentDraft;
  const currentPrompt = currentDraft?.seed_prompt || request.currentPrompt || settings.prompt || "";
  const historyText = history
    .map((entry) => `${entry.role === "user" ? "User" : "Assistant"}: ${entry.content}`)
    .join("\n");

  return [
    { role: "developer" as const, content: chatDeveloperPrompt },
    {
      role: "user" as const,
      content: [
        "<app_context>",
        `selected_voice: ${settings.voice || "null"}`,
        `reference_mode: ${settings.referenceMode || "none"}`,
        `audio_reference_count: ${(settings.audioUrls || []).filter(Boolean).length}`,
        `has_image_reference: ${imageReferenceActive ? "true" : "false"}`,
        imageReferenceActive
          ? `image_reference_summary: ${compactText(request.imageReferenceSummary, 500) || fallbackImageReferenceSummary}`
          : "image_reference_summary: none",
        imageReferenceActive
          ? "image_reference_generation: image_url will be sent separately by the app; do not include the URL in the prompt"
          : "image_reference_generation: none",
        `output_format: ${settings.outputFormat || DEFAULT_OUTPUT_FORMAT}`,
        `sample_rate: ${settings.sampleRate || DEFAULT_SAMPLE_RATE}`,
        currentPrompt ? `current_seed_prompt: ${currentPrompt}` : "current_seed_prompt: none",
        historyText ? `recent_conversation:\n${historyText}` : "recent_conversation: none",
        "</app_context>",
        "",
        "<user_message>",
        cleanText(request.message),
        "</user_message>",
      ].join("\n"),
    },
  ];
}

function parseToolArguments(value: unknown) {
  if (typeof value !== "string") return {};
  try {
    return JSON.parse(value) as { seed_prompt?: string; settings?: Record<string, unknown> };
  } catch {
    return {};
  }
}

function functionCalls(response: unknown) {
  const output = (response as { output?: unknown[] }).output || [];
  return output.filter(
    (item): item is { type: string; name: string; call_id: string; arguments: string } =>
      Boolean(
        item &&
          typeof item === "object" &&
          (item as { type?: string }).type === "function_call" &&
          (item as { name?: string }).name === "validate_seed_audio_draft",
      ),
  );
}

export async function createChatResponse(openai: OpenAI, request: ChatRequest, options: CreateChatOptions): Promise<ChatResponse> {
  const enrichedRequest = await withImageReferenceSummary(openai, request, options);
  const input: unknown[] = buildChatMessages(enrichedRequest);
  const createParams = {
    model: options.model,
    ...(options.serviceTier ? { service_tier: options.serviceTier } : {}),
    tools: [validateSeedAudioDraftTool],
    parallel_tool_calls: false,
    text: {
      format: chatResponseFormat,
      verbosity: "low" as const,
    },
  };

  let response = await openai.responses.create({ ...createParams, input } as never);
  for (let round = 0; round < maxChatToolRounds; round += 1) {
    const calls = functionCalls(response);
    if (!calls.length) {
      return normalizeChatResponse(response.output_text, request.settings || {});
    }

    const toolOutputs = calls.map((call) => {
      const args = parseToolArguments(call.arguments);
      const validation = validateSeedAudioDraft(
        String(args.seed_prompt || ""),
        validationSettings(request.settings, args.settings || {}),
      );
      return {
        type: "function_call_output",
        call_id: call.call_id,
        output: JSON.stringify(validation),
      };
    });
    input.push(...((response as { output?: unknown[] }).output || []), ...toolOutputs);
    response = await openai.responses.create({
      ...createParams,
      input,
    } as never);
  }

  throw new Error("Chat response could not finish validation. Try shortening the request and send it again.");
}
