import { useState } from "react";
import type { ChatResponse, CoachMessage, SeedAudioDirectorOutput, SeedAudioSettings } from "../types";
import { postJson } from "../lib/api";
import { createId } from "../lib/format";

function draftToDirectorOutput(response: ChatResponse): SeedAudioDirectorOutput | undefined {
  if (!response.draft) return undefined;
  return {
    ready: true,
    reply: response.reply,
    title: response.draft.title,
    seed_prompt: response.draft.seed_prompt,
    settings: response.draft.settings,
  };
}

export function useChat(settings: SeedAudioSettings) {
  const [messages, setMessages] = useState<CoachMessage[]>([
    {
      id: createId("coach"),
      role: "assistant",
      createdAt: new Date().toISOString(),
      content: "Tell me the scene you want. I can chat through ideas, then make a polished Seed Audio prompt when you ask.",
    },
  ]);
  const [busy, setBusy] = useState(false);

  async function sendMessage(message: string) {
    const trimmed = message.trim();
    if (!trimmed || busy) return;

    const userMessage: CoachMessage = {
      id: createId("user"),
      role: "user",
      content: trimmed,
      createdAt: new Date().toISOString(),
    };
    const history = messages.slice(-10).map(({ role, content }) => ({ role, content }));
    setMessages((current) => [...current, userMessage]);
    setBusy(true);

    try {
      const response = await postJson<ChatResponse>("/api/chat", {
        message: trimmed,
        currentPrompt: settings.prompt,
        settings,
        history,
      });
      const directorOutput = draftToDirectorOutput(response);
      setMessages((current) => [
        ...current,
        {
          id: createId("assistant"),
          role: "assistant",
          content: response.reply,
          ...(directorOutput ? { directorOutput } : {}),
          createdAt: new Date().toISOString(),
        },
      ]);
    } catch (error) {
      setMessages((current) => [
        ...current,
        {
          id: createId("assistant"),
          role: "assistant",
          content: error instanceof Error ? error.message : "SceneMaker chat request failed.",
          createdAt: new Date().toISOString(),
        },
      ]);
    } finally {
      setBusy(false);
    }
  }

  return { messages, busy, sendMessage };
}
