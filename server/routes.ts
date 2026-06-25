import type { Express, Request, Response } from "express";
import { fal } from "@fal-ai/client";
import multer from "multer";
import path from "node:path";
import { File } from "node:buffer";
import OpenAI from "openai";
import { SEED_AUDIO_MODEL_ID, seedAudioResearch } from "./research.js";
import {
  buildDirectorUserContent,
  directorResponseFormat,
  directorRetryInstruction,
  parseDirectorOutput,
  seedAudioDirectorDeveloperPrompt,
  shouldRetryDirectorOutput,
} from "./director.js";
import { normalizeSeedAudioInput, type SeedAudioGenerateBody } from "./seedAudio.js";

type PromptCoachBody = {
  message?: string;
  currentPrompt?: string;
  settings?: SeedAudioGenerateBody;
  history?: Array<{ role: "user" | "assistant"; content: string }>;
};
const serviceTiers = new Set(["auto", "default", "flex", "scale", "priority"]);
const upload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: 10 * 1024 * 1024,
    files: 1,
  },
});
const audioUploadExtensions = new Set([".wav", ".mp3", ".pcm", ".ogg", ".opus"]);
const audioUploadMimeTypes = new Set([
  "audio/wav",
  "audio/wave",
  "audio/x-wav",
  "audio/mpeg",
  "audio/mp3",
  "audio/pcm",
  "audio/ogg",
  "audio/opus",
  "application/ogg",
  "application/octet-stream",
]);
const imageUploadExtensions = new Set([".jpg", ".jpeg", ".png", ".webp"]);
const imageUploadMimeTypes = new Set(["image/jpeg", "image/png", "image/webp"]);

function openAiModel() {
  return process.env.OPENAI_MODEL || "gpt-5.5";
}

function openAiServiceTier() {
  const requested = process.env.OPENAI_SERVICE_TIER;
  return requested && serviceTiers.has(requested) ? requested : undefined;
}

function openAiMode() {
  return process.env.OPENAI_MODE || "instant";
}

function providerStatus() {
  return {
    falConfigured: Boolean(process.env.FAL_KEY || process.env.FAL_API_KEY),
    openAiConfigured: Boolean(process.env.OPENAI_API_KEY),
    modelId: SEED_AUDIO_MODEL_ID,
    openAiModel: openAiModel(),
    openAiServiceTier: openAiServiceTier(),
    openAiMode: openAiMode(),
  };
}

function sendError(res: Response, status: number, message: string, details?: unknown) {
  res.status(status).json({ error: message, details });
}

function uploadKind(value: unknown): "audio" | "image" | null {
  return value === "audio" || value === "image" ? value : null;
}

function validateReferenceUpload(file: Express.Multer.File, kind: "audio" | "image") {
  const extension = path.extname(file.originalname || "").toLowerCase();
  const contentType = (file.mimetype || "application/octet-stream").toLowerCase();
  const allowedExtensions = kind === "audio" ? audioUploadExtensions : imageUploadExtensions;
  const allowedMimeTypes = kind === "audio" ? audioUploadMimeTypes : imageUploadMimeTypes;

  if (!allowedExtensions.has(extension) && !allowedMimeTypes.has(contentType)) {
    throw new Error(
      kind === "audio"
        ? "Audio references must be wav, mp3, pcm, ogg, or opus files."
        : "Image references must be jpeg, png, or webp files.",
    );
  }
}

async function createDirectorOutput(openai: OpenAI, body: PromptCoachBody) {
  const serviceTier = openAiServiceTier();
  const compactHistory = (body.history || [])
    .slice(-8)
    .map((entry) => `${entry.role === "user" ? "User" : "Director"}: ${entry.content}`)
    .join("\n\n");
  const userContent = buildDirectorUserContent({
    message: String(body.message || "").trim(),
    currentPrompt: body.currentPrompt || "",
    settings: body.settings || {},
    conversation: compactHistory,
  });
  const input = [
    { role: "developer" as const, content: seedAudioDirectorDeveloperPrompt },
    { role: "user" as const, content: userContent },
  ];
  const createParams = {
    model: openAiModel(),
    ...(serviceTier
      ? { service_tier: serviceTier as "auto" | "default" | "flex" | "scale" | "priority" }
      : {}),
    text: {
      format: directorResponseFormat,
      verbosity: "low" as const,
    },
  };

  const response = await openai.responses.create({
    ...createParams,
    input,
  });
  let output = parseDirectorOutput(response.output_text);

  if (shouldRetryDirectorOutput(output)) {
    const retryResponse = await openai.responses.create({
      ...createParams,
      input: [
        ...input,
        { role: "assistant" as const, content: response.output_text },
        { role: "user" as const, content: directorRetryInstruction },
      ],
    });
    output = parseDirectorOutput(retryResponse.output_text);
  }

  if (shouldRetryDirectorOutput(output)) {
    throw new Error("Director seed_prompt exceeded 2,000 characters after retry.");
  }

  return output;
}

export function attachApiRoutes(app: Express) {
  app.get("/api/config", (_req: Request, res: Response) => {
    res.json({
      ...providerStatus(),
      research: seedAudioResearch,
    });
  });

  app.post("/api/upload-reference", (req: Request, res: Response) => {
    upload.single("file")(req, res, async (uploadError) => {
      if (uploadError) {
        const message =
          uploadError instanceof multer.MulterError && uploadError.code === "LIMIT_FILE_SIZE"
            ? "Reference files must be 10MB or smaller."
            : uploadError instanceof Error
              ? uploadError.message
              : "Reference upload failed.";
        return sendError(res, 400, message);
      }

      const falKey = process.env.FAL_KEY || process.env.FAL_API_KEY;
      if (!falKey) {
        return sendError(res, 503, "FAL_KEY is not configured on the server.");
      }

      const kind = uploadKind(req.body.kind);
      if (!kind) {
        return sendError(res, 400, "Upload kind must be audio or image.");
      }
      if (!req.file) {
        return sendError(res, 400, "Choose a reference file to upload.");
      }

      try {
        validateReferenceUpload(req.file, kind);
        fal.config({ credentials: falKey });

        const fileBytes = Uint8Array.from(req.file.buffer);
        const uploadFile = new File([fileBytes], req.file.originalname || `${kind}-reference`, {
          type: req.file.mimetype || "application/octet-stream",
        });
        const url = await fal.storage.upload(uploadFile, { lifecycle: { expiresIn: "30d" } });

        res.json({
          url,
          kind,
          fileName: req.file.originalname,
          fileSize: req.file.size,
          contentType: req.file.mimetype,
        });
      } catch (error) {
        return sendError(
          res,
          400,
          error instanceof Error ? error.message : "Reference upload failed.",
        );
      }
    });
  });

  app.post("/api/generate", async (req: Request, res: Response) => {
    const falKey = process.env.FAL_KEY || process.env.FAL_API_KEY;
    if (!falKey) {
      return sendError(res, 503, "FAL_KEY is not configured on the server.");
    }

    let input: ReturnType<typeof normalizeSeedAudioInput>;
    try {
      input = normalizeSeedAudioInput(req.body);
    } catch (error) {
      return sendError(res, 400, error instanceof Error ? error.message : "Invalid request.");
    }

    fal.config({ credentials: falKey });

    const queueLogs: string[] = [];
    try {
      const result = await fal.subscribe(SEED_AUDIO_MODEL_ID, {
        input,
        logs: true,
        onQueueUpdate: (update) => {
          if (update.status === "IN_PROGRESS" && Array.isArray(update.logs)) {
            update.logs
              .map((log) => log.message)
              .filter(Boolean)
              .forEach((message) => queueLogs.push(message));
          }
        },
      });

      res.json({
        requestId: result.requestId,
        audio: result.data.audio,
        input,
        logs: queueLogs,
      });
    } catch (error) {
      return sendError(
        res,
        502,
        error instanceof Error ? error.message : "Seed Audio generation failed.",
      );
    }
  });

  async function handleDirectorRequest(req: Request, res: Response) {
    const apiKey = process.env.OPENAI_API_KEY;
    if (!apiKey) {
      return sendError(res, 503, "OPENAI_API_KEY is not configured on the server.");
    }

    const body = req.body as PromptCoachBody;
    const message = String(body.message || "").trim();
    if (!message) {
      return sendError(res, 400, "Message is required.");
    }

    const openai = new OpenAI({ apiKey });
    try {
      res.json(await createDirectorOutput(openai, { ...body, message }));
    } catch (error) {
      return sendError(
        res,
        502,
        error instanceof Error ? error.message : "Seed Audio Director request failed.",
      );
    }
  }

  app.post("/api/director", handleDirectorRequest);
  app.post("/api/prompt-coach", handleDirectorRequest);
}
