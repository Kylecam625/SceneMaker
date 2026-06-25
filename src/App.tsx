import {
  AlertCircle,
  AudioWaveform,
  Bot,
  CheckCircle2,
  ChevronDown,
  Copy,
  Download,
  FolderOpen,
  History,
  Image,
  Link,
  Loader2,
  Mic2,
  Moon,
  Pause,
  Play,
  Plus,
  Radio,
  RefreshCw,
  Search,
  Send,
  Settings2,
  SlidersHorizontal,
  Sparkles,
  Sun,
  Trash2,
  UploadCloud,
  Wand2,
  X,
} from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import type { CSSProperties, FormEvent, ReactNode } from "react";
import { buildAudioFacts, formatPlaybackTime, formatRemainingTime, getTransportControls } from "./audioPlayer";
import { applyDirectorOutputToSettings, directorPromptPreview } from "./director";
import { buildSettingsSummary } from "./settingsSummary";
import type {
  CoachMessage,
  Generation,
  OutputFormat,
  ReferenceMode,
  SampleRate,
  SeedAudioDirectorOutput,
  SeedAudioSettings,
} from "./types";

const HISTORY_KEY = "seed-audio-studio.generations";
const THEME_KEY = "seed-audio-studio.theme";
const MODEL_ID = "bytedance/seed-audio-1.0";
const ENGLISH_ONLY_DIRECTIVE =
  "English-only output. Use English for all speech, dialogue, narration, lyrics, and vocalizations.";
const nonEnglishScriptPattern =
  /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Hangul}\p{Script=Arabic}\p{Script=Cyrillic}\p{Script=Hebrew}\p{Script=Devanagari}\p{Script=Thai}\p{Script=Greek}]+/gu;
type ThemeMode = "light" | "dark";
type PlaybackSnapshot = {
  currentTime: number;
  duration: number;
};

const voiceOptions = [
  { id: "", label: "Auto voice", meta: "Let Seed Audio choose" },
  { id: "vivi_mixed_en_zh_ja_es_id", label: "Vivi", meta: "EN ZH JA ES ID" },
  { id: "mindy_en_es_id_pt_zh", label: "Mindy", meta: "EN ES ID PT ZH" },
  { id: "kian_en_zh", label: "Kian", meta: "EN ZH" },
  { id: "cedric_en_zh", label: "Cedric", meta: "EN ZH" },
  { id: "sophie_en_zh", label: "Sophie", meta: "EN ZH" },
  { id: "jean_en_zh", label: "Jean", meta: "EN ZH" },
  { id: "magnus_en_zh", label: "Magnus", meta: "EN ZH" },
  { id: "mabel_en_zh", label: "Mabel", meta: "EN ZH" },
  { id: "nadia_en_zh", label: "Nadia", meta: "EN ZH" },
  { id: "opal_en_zh", label: "Opal", meta: "EN ZH" },
  { id: "pearl_en_zh", label: "Pearl", meta: "EN ZH" },
  { id: "quentin_en_zh", label: "Quentin", meta: "EN ZH" },
  { id: "corinne_mixed_en_zh", label: "Corinne", meta: "Mixed EN ZH" },
  { id: "esther_mixed_en_zh", label: "Esther", meta: "Mixed EN ZH" },
  { id: "lyla_mixed_en_zh", label: "Lyla", meta: "Mixed EN ZH" },
  { id: "tracy_es_zh", label: "Tracy", meta: "ES ZH" },
  { id: "sandy_es_mixed_en_zh", label: "Sandy", meta: "ES Mixed EN ZH" },
  { id: "felix_zh", label: "Felix", meta: "ZH" },
  { id: "celeste_zh", label: "Celeste", meta: "ZH" },
  { id: "monkey_king_zh", label: "Monkey King", meta: "ZH" },
];

const initialSettings: SeedAudioSettings = {
  prompt:
    "Generate a short English-language suspense radio drama in a late-night convenience store. Rain taps on the glass, a tired detective speaks close to the mic in English, and distant thunder rolls under the dialogue.",
  voice: "",
  referenceMode: "none",
  audioUrls: ["", "", ""],
  imageUrl: "",
  outputFormat: "mp3",
  sampleRate: 24000,
  speed: 1,
  volume: 1,
  pitch: 0,
};

const quickCoachActions = [
  "Write a cinematic scene",
  "Make this more emotional",
  "Add reference direction",
  "Revise the current scene",
];

type CoachReply = {
  message: string;
  directorOutput: SeedAudioDirectorOutput;
};

const promptHeadingPattern =
  /^(?:#{1,6}\s*)?(?:[*_`~\s]*)?(?:prompt pass|(?:(?:ready[-\s]?to[-\s]?run|final|seed audio|use this|copy[-\s]?paste|production|scene)\s+)?prompt(?:\s*(?:option|variation)?\s*\d+)?)(?:[*_`~\s]*)?:?\s*$/i;
const promptInlinePattern =
  /^(?:[-*+]\s*)?(?:\d+[.)]\s*)?(?:#{1,6}\s*)?(?:[*_`~\s]*)?(?:prompt pass|(?:(?:ready[-\s]?to[-\s]?run|final|seed audio|use this|copy[-\s]?paste|production|scene)\s+)?prompt(?:\s*(?:option|variation)?\s*\d+)?)(?:[*_`~\s]*)?\s*[:\-]\s*(.+)$/i;
const promptStopPattern =
  /^(?:#{1,6}\s*)?(?:[*_`~\s]*)?(?:why this works|notes?|rationale|explanation|settings?|controls?|constraints?|usage|how to use|reference strategy|additional tips?)\b/i;
const nextPromptOptionPattern = /^(?:#{1,6}\s*)?(?:[*_`~\s]*)?(?:variation|option)\s*[2-9]\b/i;
const promptPreambleLinePattern =
  /^(?:(?:of course|sure|absolutely|certainly)[,.\s]*)?(?:here(?:'s| is)|below is|this is)\s+(?:a|the\s+)?(?:ready[-\s]?to[-\s]?run\s+|final\s+)?prompt(?:\s+for\s+.+)?\s*:?\s*$/i;

function id(prefix = "id") {
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
}

function readHistory(): Generation[] {
  try {
    const raw = window.localStorage.getItem(HISTORY_KEY);
    return raw ? (JSON.parse(raw) as Generation[]) : [];
  } catch {
    return [];
  }
}

function readTheme(): ThemeMode {
  try {
    const stored = window.localStorage.getItem(THEME_KEY);
    return stored === "light" || stored === "dark" ? stored : "dark";
  } catch {
    return "dark";
  }
}

function formatDate(value: string) {
  return new Intl.DateTimeFormat(undefined, {
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
  }).format(new Date(value));
}

function titleFromPrompt(prompt: string) {
  const words = prompt
    .replace(/[^a-zA-Z0-9\s-]/g, "")
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 6);
  return words.length ? words.join(" ") : "Untitled generation";
}

function apiErrorMessage(error: unknown) {
  if (error instanceof Error) return error.message;
  return "Something went wrong.";
}

function promptRequestsEnglish(prompt: string) {
  return /\benglish\b/i.test(prompt);
}

function normalizeEnglishPromptText(prompt: string) {
  return prompt
    .normalize("NFKC")
    .replace(/[“”]/g, "\"")
    .replace(/[‘’]/g, "'")
    .replace(/[–—]/g, "-")
    .replace(nonEnglishScriptPattern, "")
    .replace(/[ \t]+/g, " ")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

function withEnglishOnlyDirective(prompt: string) {
  const normalizedPrompt = normalizeEnglishPromptText(prompt);
  if (!normalizedPrompt || promptRequestsEnglish(normalizedPrompt)) return normalizedPrompt;
  return `${ENGLISH_ONLY_DIRECTIVE}\n\n${normalizedPrompt}`.slice(0, 2048);
}

async function postJson<T>(path: string, body: unknown): Promise<T> {
  const response = await fetch(path, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new Error(data.error || `Request failed with ${response.status}`);
  }
  return data as T;
}

function stripMarkdownLine(line: string) {
  return line
    .trim()
    .replace(/^>\s?/, "")
    .replace(/^(?:[-*+]|\d+[.)])\s+/, "")
    .replace(/^#{1,6}\s+/, "")
    .replace(/\*\*(.*?)\*\*/g, "$1")
    .replace(/__(.*?)__/g, "$1")
    .replace(/`([^`]+)`/g, "$1")
    .trim();
}

function cleanPromptCandidate(text: string) {
  const lines = text
    .replace(/\r\n/g, "\n")
    .replace(/^\s*```[a-zA-Z0-9_-]*\s*/m, "")
    .replace(/\s*```\s*$/m, "")
    .split("\n")
    .map(stripMarkdownLine)
    .filter(Boolean);

  while (lines.length && (promptHeadingPattern.test(lines[0]) || promptPreambleLinePattern.test(lines[0]))) {
    lines.shift();
  }

  if (lines.length) {
    const inlinePrompt = lines[0].match(promptInlinePattern);
    if (inlinePrompt) lines[0] = inlinePrompt[1].trim();
  }

  return lines
    .join("\n")
    .replace(
      /^(?:(?:of course|sure|absolutely|certainly)[,.\s]*)?(?:here(?:'s| is)|below is|this is)\s+(?:a|the\s+)?(?:ready[-\s]?to[-\s]?run\s+|final\s+)?prompt(?:\s+for\s+[^:\n]+)?\s*:\s*/i,
      "",
    )
    .replace(/^["'“”]+|["'“”]+$/g, "")
    .trim()
    .slice(0, 2048);
}

function collectPromptSection(lines: string[], startIndex: number, firstLine = "") {
  const collected = firstLine.trim() ? [firstLine] : [];

  for (let index = startIndex; index < lines.length; index += 1) {
    const line = lines[index];
    const trimmed = line.trim();
    const stripped = stripMarkdownLine(line);

    if (!trimmed) {
      if (collected.length) collected.push("");
      continue;
    }

    if (
      collected.length &&
      (promptStopPattern.test(stripped) ||
        nextPromptOptionPattern.test(stripped) ||
        (/^#{1,6}\s+/.test(trimmed) && !promptHeadingPattern.test(stripped)))
    ) {
      break;
    }

    collected.push(line);
  }

  return cleanPromptCandidate(collected.join("\n"));
}

function looksLikePrompt(candidate: string, original: string) {
  if (!candidate) return false;
  if (/^(generate|create|produce|make|use @audio|capture|record)\b/i.test(candidate)) return true;
  return /prompt pass|here(?:'s| is).{0,80}prompt|ready[-\s]?to[-\s]?run|final\s+prompt|copy[-\s]?paste/i.test(
    original,
  );
}

function extractPromptFromCoach(content: string, structuredPrompt = "") {
  const fromStructuredOutput = cleanPromptCandidate(structuredPrompt);
  if (fromStructuredOutput) return fromStructuredOutput;

  const normalized = content.replace(/\r\n/g, "\n");
  const fencedBlockPattern = /```(?:[a-zA-Z0-9_-]+)?\s*\n([\s\S]*?)```/g;
  let firstFencedPrompt = "";
  let fencedBlockMatch: RegExpExecArray | null;

  while ((fencedBlockMatch = fencedBlockPattern.exec(normalized))) {
    const beforeBlock = normalized.slice(Math.max(0, fencedBlockMatch.index - 180), fencedBlockMatch.index);
    const candidate = cleanPromptCandidate(fencedBlockMatch[1]);
    if (!candidate) continue;
    if (/prompt|ready|copy|use/i.test(beforeBlock)) return candidate;
    if (!firstFencedPrompt) firstFencedPrompt = candidate;
  }

  if (firstFencedPrompt) return firstFencedPrompt;

  const lines = normalized.split("\n");
  for (let index = 0; index < lines.length; index += 1) {
    const stripped = stripMarkdownLine(lines[index]);
    const inlinePrompt = stripped.match(promptInlinePattern);
    if (inlinePrompt) return collectPromptSection(lines, index + 1, inlinePrompt[1]);
    if (promptHeadingPattern.test(stripped) || promptPreambleLinePattern.test(stripped)) {
      return collectPromptSection(lines, index + 1);
    }
  }

  const fallbackLines: string[] = [];
  for (const line of lines) {
    const stripped = stripMarkdownLine(line);
    if (!fallbackLines.length && (!stripped || promptPreambleLinePattern.test(stripped))) continue;
    if (fallbackLines.length && promptStopPattern.test(stripped)) break;
    fallbackLines.push(line);
  }

  const fallback = cleanPromptCandidate(fallbackLines.join("\n"));
  return looksLikePrompt(fallback, normalized) ? fallback : "";
}

function renderInlineMarkdown(text: string, keyPrefix: string): ReactNode[] {
  const nodes: ReactNode[] = [];
  const inlinePattern = /(`[^`]+`|\*\*[^*]+?\*\*|__[^_]+?__|\*[^*\s][^*]*?\*|_[^_\s][^_]*?_|!\[[^\]]*\]\((https?:\/\/[^)\s]+)\)|\[[^\]]+\]\((https?:\/\/[^)\s]+)\))/g;
  let lastIndex = 0;
  let match: RegExpExecArray | null;

  while ((match = inlinePattern.exec(text))) {
    if (match.index > lastIndex) nodes.push(text.slice(lastIndex, match.index));

    const token = match[0];
    const key = `${keyPrefix}-${match.index}`;

    if (token.startsWith("`")) {
      nodes.push(<code key={key}>{token.slice(1, -1)}</code>);
    } else if (token.startsWith("**") || token.startsWith("__")) {
      nodes.push(<strong key={key}>{token.slice(2, -2)}</strong>);
    } else if (token.startsWith("*") || token.startsWith("_")) {
      nodes.push(<em key={key}>{token.slice(1, -1)}</em>);
    } else if (token.startsWith("![")) {
      const label = token.match(/^!\[([^\]]*)\]/)?.[1] || "image";
      nodes.push(label);
    } else {
      const linkMatch = token.match(/^\[([^\]]+)\]\((https?:\/\/[^)\s]+)\)$/);
      if (linkMatch) {
        nodes.push(
          <a key={key} href={linkMatch[2]} target="_blank" rel="noreferrer">
            {linkMatch[1]}
          </a>,
        );
      } else {
        nodes.push(token);
      }
    }

    lastIndex = match.index + token.length;
  }

  if (lastIndex < text.length) nodes.push(text.slice(lastIndex));
  return nodes;
}

function renderInlineLines(lines: string[], keyPrefix: string) {
  return lines.flatMap((line, index) => [
    ...(index > 0 ? [<br key={`${keyPrefix}-br-${index}`} />] : []),
    ...renderInlineMarkdown(line, `${keyPrefix}-${index}`),
  ]);
}

function MarkdownMessage({ content }: { content: string }) {
  const lines = content.replace(/\r\n/g, "\n").split("\n");
  const blocks: ReactNode[] = [];
  let index = 0;

  while (index < lines.length) {
    const line = lines[index];
    const trimmed = line.trim();
    const key = `md-${index}`;

    if (!trimmed) {
      index += 1;
      continue;
    }

    if (/^```/.test(trimmed)) {
      const codeLines: string[] = [];
      index += 1;
      while (index < lines.length && !/^```/.test(lines[index].trim())) {
        codeLines.push(lines[index]);
        index += 1;
      }
      if (index < lines.length) index += 1;
      blocks.push(
        <pre key={key}>
          <code>{codeLines.join("\n")}</code>
        </pre>,
      );
      continue;
    }

    const headingMatch = trimmed.match(/^(#{1,6})\s+(.+)$/);
    if (headingMatch) {
      blocks.push(<h3 key={key}>{renderInlineMarkdown(headingMatch[2], key)}</h3>);
      index += 1;
      continue;
    }

    if (/^>\s?/.test(trimmed)) {
      const quoteLines: string[] = [];
      while (index < lines.length && /^>\s?/.test(lines[index].trim())) {
        quoteLines.push(lines[index].trim().replace(/^>\s?/, ""));
        index += 1;
      }
      blocks.push(<blockquote key={key}>{renderInlineLines(quoteLines, key)}</blockquote>);
      continue;
    }

    if (/^[-*+]\s+/.test(trimmed)) {
      const items: string[] = [];
      while (index < lines.length && /^[-*+]\s+/.test(lines[index].trim())) {
        items.push(lines[index].trim().replace(/^[-*+]\s+/, ""));
        index += 1;
      }
      blocks.push(
        <ul key={key}>
          {items.map((item, itemIndex) => (
            <li key={`${key}-${itemIndex}`}>{renderInlineMarkdown(item, `${key}-${itemIndex}`)}</li>
          ))}
        </ul>,
      );
      continue;
    }

    if (/^\d+[.)]\s+/.test(trimmed)) {
      const items: string[] = [];
      while (index < lines.length && /^\d+[.)]\s+/.test(lines[index].trim())) {
        items.push(lines[index].trim().replace(/^\d+[.)]\s+/, ""));
        index += 1;
      }
      blocks.push(
        <ol key={key}>
          {items.map((item, itemIndex) => (
            <li key={`${key}-${itemIndex}`}>{renderInlineMarkdown(item, `${key}-${itemIndex}`)}</li>
          ))}
        </ol>,
      );
      continue;
    }

    const paragraphLines: string[] = [];
    while (
      index < lines.length &&
      lines[index].trim() &&
      !/^```/.test(lines[index].trim()) &&
      !/^(#{1,6})\s+/.test(lines[index].trim()) &&
      !/^>\s?/.test(lines[index].trim()) &&
      !/^[-*+]\s+/.test(lines[index].trim()) &&
      !/^\d+[.)]\s+/.test(lines[index].trim())
    ) {
      paragraphLines.push(lines[index].trim());
      index += 1;
    }
    blocks.push(<p key={key}>{renderInlineLines(paragraphLines, key)}</p>);
  }

  return <div className="message-markdown">{blocks}</div>;
}

function offlineCoachReply(message: string, settings: SeedAudioSettings): CoachReply {
  const englishPrompt = withEnglishOnlyDirective(settings.prompt).slice(0, 2000);
  const usesAudio = settings.referenceMode === "audio";
  const usesImage = settings.referenceMode === "image";
  const referenceLine = usesAudio
    ? "I kept audio references app-managed; mention only the @Audio markers that have uploaded URLs."
    : usesImage
      ? "I kept the image reference app-managed and made the audio direction explicit."
      : "I kept this text-only; add references only when you need identity, ambience, or visual mood.";
  const directorOutput: SeedAudioDirectorOutput = {
    ready: true,
    reply: `${referenceLine} The scene is ready to review.`,
    title: /emotional|warm|romance|tender/i.test(message) ? "Close Signal" : "Directed Scene",
    seed_prompt: englishPrompt,
    settings: {
      voice: settings.voice || null,
      output_format: settings.outputFormat,
      sample_rate: settings.sampleRate,
      speed: settings.speed,
      volume: settings.volume,
      pitch: settings.pitch,
    },
  };

  return {
    message: directorOutput.reply,
    directorOutput,
  };
}

function Field({
  label,
  detail,
  children,
}: {
  label: string;
  detail?: string;
  children: React.ReactNode;
}) {
  return (
    <label className="field">
      <span className="field-head">
        <span>{label}</span>
        {detail ? <small>{detail}</small> : null}
      </span>
      {children}
    </label>
  );
}

function RangeControl({
  label,
  min,
  max,
  step,
  value,
  display,
  onChange,
}: {
  label: string;
  min: number;
  max: number;
  step: number;
  value: number;
  display: string;
  onChange: (value: number) => void;
}) {
  return (
    <div className="range-control">
      <div className="range-label">
        <span>{label}</span>
        <strong>{display}</strong>
      </div>
      <input
        aria-label={label}
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={(event) => onChange(Number(event.target.value))}
      />
    </div>
  );
}

function Waveform({ seed, active }: { seed: string; active?: boolean }) {
  const bars = useMemo(() => {
    const base = seed.split("").reduce((sum, char) => sum + char.charCodeAt(0), 0);
    return Array.from({ length: 44 }, (_, index) => 8 + ((base + index * 13) % 25));
  }, [seed]);

  return (
    <div className={`waveform ${active ? "active" : ""}`} aria-hidden="true">
      {bars.map((height, index) => (
        <span key={index} style={{ height }} />
      ))}
    </div>
  );
}

function StatusBadge({
  ok,
  label,
}: {
  ok: boolean;
  label: string;
}) {
  return (
    <span className={`status-badge ${ok ? "ready" : "missing"}`}>
      {ok ? <CheckCircle2 size={14} /> : <AlertCircle size={14} />}
      {label}
    </span>
  );
}

function App() {
  const [theme, setTheme] = useState<ThemeMode>(readTheme);
  const [settings, setSettings] = useState<SeedAudioSettings>(initialSettings);
  const [generations, setGenerations] = useState<Generation[]>(readHistory);
  const [config, setConfig] = useState<{
    falConfigured: boolean;
    openAiConfigured: boolean;
    modelId: string;
    openAiModel: string;
    openAiServiceTier?: string;
    openAiMode?: string;
  } | null>(null);
  const [isGenerating, setIsGenerating] = useState(false);
  const [generateError, setGenerateError] = useState("");
  const [uploadError, setUploadError] = useState("");
  const [uploadingRefs, setUploadingRefs] = useState<Record<string, boolean>>({});
  const [extraSettingsOpen, setExtraSettingsOpen] = useState(false);
  const [filter, setFilter] = useState("");
  const [playingId, setPlayingId] = useState<string | null>(null);
  const [playbackById, setPlaybackById] = useState<Record<string, PlaybackSnapshot>>({});
  const [coachInput, setCoachInput] = useState("");
  const [coachBusy, setCoachBusy] = useState(false);
  const [coachMessages, setCoachMessages] = useState<CoachMessage[]>([
    {
      id: id("coach"),
      role: "assistant",
      createdAt: new Date().toISOString(),
      content:
        "Tell me the scene you want. I will write a compact Seed Audio script with voices, sound design, pacing, and supported settings.",
    },
  ]);

  const audioRefs = useRef<Record<string, HTMLAudioElement | null>>({});

  useEffect(() => {
    fetch("/api/config")
      .then((response) => response.json())
      .then(setConfig)
      .catch(() => setConfig({ falConfigured: false, openAiConfigured: false, modelId: MODEL_ID, openAiModel: "unknown" }));
  }, []);

  useEffect(() => {
    window.localStorage.setItem(HISTORY_KEY, JSON.stringify(generations.slice(0, 50)));
  }, [generations]);

  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    window.localStorage.setItem(THEME_KEY, theme);
  }, [theme]);

  const filteredGenerations = useMemo(() => {
    const query = filter.trim().toLowerCase();
    if (!query) return generations;
    return generations.filter((generation) =>
      [generation.title, generation.prompt, generation.settings.outputFormat]
        .join(" ")
        .toLowerCase()
        .includes(query),
    );
  }, [filter, generations]);

  const promptLength = settings.prompt.length;
  const selectedVoice = voiceOptions.find((voice) => voice.id === settings.voice) || voiceOptions[0];
  const isReferenceUploading = Object.values(uploadingRefs).some(Boolean);
  const canGenerate = settings.prompt.trim().length > 0 && promptLength <= 2048 && !isGenerating && !isReferenceUploading;
  const settingsSummary = buildSettingsSummary(settings);

  function patchSettings(patch: Partial<SeedAudioSettings>) {
    setSettings((current) => ({ ...current, ...patch }));
  }

  function toggleTheme() {
    setTheme((current) => (current === "dark" ? "light" : "dark"));
  }

  function selectReferenceMode(referenceMode: ReferenceMode) {
    patchSettings({
      referenceMode,
      ...(referenceMode !== "audio" ? { audioUrls: ["", "", ""] } : {}),
      ...(referenceMode !== "image" ? { imageUrl: "" } : {}),
    });
  }

  function setAudioUrl(index: number, value: string) {
    setSettings((current) => {
      const next = [...current.audioUrls];
      next[index] = value;
      return { ...current, audioUrls: next };
    });
  }

  async function uploadReferenceFile(file: File | undefined, kind: "audio" | "image", index = 0) {
    if (!file) return;

    const uploadKey = kind === "audio" ? `audio-${index}` : "image";
    setUploadError("");
    setUploadingRefs((current) => ({ ...current, [uploadKey]: true }));

    try {
      const formData = new FormData();
      formData.append("kind", kind);
      formData.append("file", file);

      const response = await fetch("/api/upload-reference", {
        method: "POST",
        body: formData,
      });
      const data = await response.json().catch(() => ({}));

      if (!response.ok) {
        throw new Error(data.error || `Upload failed with ${response.status}`);
      }

      if (kind === "audio") {
        setAudioUrl(index, data.url);
      } else {
        patchSettings({ imageUrl: data.url });
      }
    } catch (error) {
      setUploadError(apiErrorMessage(error));
    } finally {
      setUploadingRefs((current) => ({ ...current, [uploadKey]: false }));
    }
  }

  async function generateAudio() {
    if (!canGenerate) return;
    setIsGenerating(true);
    setGenerateError("");
    try {
      const result = await postJson<{
        requestId: string;
        audio: Generation["audio"];
        logs: string[];
      }>("/api/generate", settings);

      const generation: Generation = {
        id: id("gen"),
        title: titleFromPrompt(settings.prompt),
        createdAt: new Date().toISOString(),
        requestId: result.requestId,
        prompt: settings.prompt,
        settings,
        audio: result.audio,
        logs: result.logs || [],
      };

      setGenerations((current) => [generation, ...current].slice(0, 50));
      setPlayingId(generation.id);
      setTimeout(() => audioRefs.current[generation.id]?.play().catch(() => undefined), 50);
    } catch (error) {
      setGenerateError(apiErrorMessage(error));
    } finally {
      setIsGenerating(false);
    }
  }

  function togglePlayback(generation: Generation) {
    const currentAudio = audioRefs.current[generation.id];
    if (!currentAudio) return;
    Object.entries(audioRefs.current).forEach(([key, audio]) => {
      if (key !== generation.id && audio && !audio.paused) audio.pause();
    });
    if (!currentAudio.paused) {
      currentAudio.pause();
      setPlayingId(null);
      syncPlayback(generation.id);
    } else {
      currentAudio
        .play()
        .then(() => {
          setPlayingId(generation.id);
          syncPlayback(generation.id);
        })
        .catch(() => undefined);
    }
  }

  function pausePlayback(generation: Generation) {
    const currentAudio = audioRefs.current[generation.id];
    if (!currentAudio) return;
    currentAudio.pause();
    setPlayingId((current) => (current === generation.id ? null : current));
    syncPlayback(generation.id);
  }

  function syncPlayback(generationId: string) {
    const audio = audioRefs.current[generationId];
    if (!audio) return;

    const next: PlaybackSnapshot = {
      currentTime: Number.isFinite(audio.currentTime) ? audio.currentTime : 0,
      duration: Number.isFinite(audio.duration) ? audio.duration : 0,
    };

    setPlaybackById((current) => {
      const previous = current[generationId];
      if (
        previous &&
        Math.abs(previous.currentTime - next.currentTime) < 0.05 &&
        Math.abs(previous.duration - next.duration) < 0.05
      ) {
        return current;
      }
      return { ...current, [generationId]: next };
    });
  }

  function seekGeneration(generationId: string, value: number) {
    const audio = audioRefs.current[generationId];
    if (!audio || !Number.isFinite(value)) return;
    audio.currentTime = value;
    syncPlayback(generationId);
  }

  async function askCoach(message = coachInput.trim()) {
    if (!message || coachBusy) return;
    const userMessage: CoachMessage = {
      id: id("user"),
      role: "user",
      content: message,
      createdAt: new Date().toISOString(),
    };
    setCoachInput("");
    setCoachBusy(true);
    setCoachMessages((current) => [...current, userMessage]);

    try {
      if (!config?.openAiConfigured) {
        throw new Error("OPENAI_API_KEY is not configured on the server.");
      }
      const result = await postJson<SeedAudioDirectorOutput>("/api/director", {
        message,
        currentPrompt: settings.prompt,
        settings,
        history: coachMessages.slice(-8).map(({ role, content }) => ({ role, content })),
      });
      setCoachMessages((current) => [
        ...current,
        {
          id: id("assistant"),
          role: "assistant",
          content: result.reply,
          directorOutput: result,
          createdAt: new Date().toISOString(),
        },
      ]);
    } catch (error) {
      const fallback = offlineCoachReply(message, settings);
      setCoachMessages((current) => [
        ...current,
        {
          id: id("assistant"),
          role: "assistant",
          content: fallback.message,
          directorOutput: fallback.directorOutput,
          createdAt: new Date().toISOString(),
          offline: true,
        },
      ]);
    } finally {
      setCoachBusy(false);
    }
  }

  function applyDirectorOutput(output: SeedAudioDirectorOutput) {
    setSettings((current) => applyDirectorOutputToSettings(current, output));
  }

  return (
    <div className="app-shell" data-theme={theme}>
      <aside className="rail" aria-label="Primary">
        <div className="brand-mark" aria-hidden="true">
          <AudioWaveform size={28} />
        </div>
        <nav>
          <button className="rail-item active" type="button" title="Generate">
            <Sparkles size={22} />
            <span>Generate</span>
          </button>
          <button className="rail-item" type="button" title="Library">
            <FolderOpen size={22} />
            <span>Library</span>
          </button>
          <button className="rail-item" type="button" title="Voices">
            <Mic2 size={22} />
            <span>Voices</span>
          </button>
          <button className="rail-item" type="button" title="Settings">
            <Settings2 size={22} />
            <span>Settings</span>
          </button>
        </nav>
        <div className="rail-foot">
          <span>{generations.length}</span>
          <small>saved</small>
        </div>
      </aside>

      <main className="studio">
        <header className="topbar">
          <div>
            <div className="title-row">
              <AudioWaveform size={24} />
              <h1>Seed Audio Studio</h1>
              <span className="version">1.0</span>
            </div>
            <p>{MODEL_ID}</p>
          </div>
          <div className="status-group" aria-label="Configuration status">
            <button
              className="theme-toggle"
              type="button"
              onClick={toggleTheme}
              title={theme === "dark" ? "Switch to light mode" : "Switch to dark mode"}
              aria-label={theme === "dark" ? "Switch to light mode" : "Switch to dark mode"}
            >
              {theme === "dark" ? <Sun size={15} /> : <Moon size={15} />}
              <span>{theme === "dark" ? "Light" : "Dark"}</span>
            </button>
            <StatusBadge ok={Boolean(config?.falConfigured)} label="fal" />
            <StatusBadge ok={Boolean(config?.openAiConfigured)} label="OpenAI director" />
          </div>
        </header>

        <div className="content-zone">
          <section className="left-stack" aria-label="Seed Audio generation controls">
            <form
              className="composer-panel"
              onSubmit={(event: FormEvent) => {
                event.preventDefault();
                void generateAudio();
              }}
            >
              <div className="prompt-grid">
                <Field label="Prompt" detail={`${promptLength} / 2048`}>
                  <textarea
                    value={settings.prompt}
                    maxLength={2048}
                    onChange={(event) => patchSettings({ prompt: event.target.value })}
                    spellCheck
                  />
                </Field>

                <div className="voice-box">
                  <Field label="Voice" detail={selectedVoice.meta}>
                    <select value={settings.voice} onChange={(event) => patchSettings({ voice: event.target.value })}>
                      {voiceOptions.map((voice) => (
                        <option key={voice.id || "auto"} value={voice.id}>
                          {voice.label} {voice.id ? `- ${voice.meta}` : ""}
                        </option>
                      ))}
                    </select>
                  </Field>
                  <div className="voice-preview">
                    <span className="preview-button">
                      <Play size={16} />
                    </span>
                    <div>
                      <strong>{selectedVoice.label}</strong>
                      <small>{selectedVoice.id || "Preset voice is optional"}</small>
                    </div>
                  </div>
                </div>
              </div>

              <section className="extra-settings-shell">
                <button
                  className="extra-settings-toggle"
                  type="button"
                  aria-expanded={extraSettingsOpen}
                  aria-controls="extra-settings-panel"
                  onClick={() => setExtraSettingsOpen((current) => !current)}
                >
                  <span className="extra-settings-title">
                    <SlidersHorizontal size={17} />
                    <span>{extraSettingsOpen ? "Hide extra settings" : "Show extra settings"}</span>
                  </span>
                  <span className="extra-settings-summary">{settingsSummary.join(" · ")}</span>
                  <ChevronDown size={18} className={extraSettingsOpen ? "open" : ""} />
                </button>

                {extraSettingsOpen ? (
                  <div id="extra-settings-panel" className="extra-settings-panel">
                    <div className="reference-panel">
                      <div className="section-title">
                        <Link size={17} />
                        <div>
                          <h2>Reference Source</h2>
                          <p>Upload local files or paste hosted URLs. Audio and image references are mutually exclusive.</p>
                        </div>
                      </div>
                      <div className="segmented" role="group" aria-label="Reference source">
                        {(["none", "audio", "image"] as ReferenceMode[]).map((mode) => (
                          <button
                            key={mode}
                            type="button"
                            className={settings.referenceMode === mode ? "selected" : ""}
                            onClick={() => selectReferenceMode(mode)}
                          >
                            {mode === "none" ? <Radio size={15} /> : mode === "audio" ? <AudioWaveform size={15} /> : <Image size={15} />}
                            {mode}
                          </button>
                        ))}
                      </div>

                      {settings.referenceMode === "audio" ? (
                        <div className="reference-grid">
                          {settings.audioUrls.map((url, index) => (
                            <Field key={index} label={`@Audio${index + 1}`} detail={index === 0 ? "Upload 30s, 10MB" : undefined}>
                              <div className="file-picker-row">
                                <input
                                  id={`audio-file-${index}`}
                                  className="file-input"
                                  type="file"
                                  accept=".wav,.mp3,.pcm,.ogg,.opus,audio/wav,audio/mpeg,audio/mp3,audio/pcm,audio/ogg,audio/opus,application/ogg"
                                  disabled={Boolean(uploadingRefs[`audio-${index}`])}
                                  onChange={(event) => {
                                    const file = event.currentTarget.files?.[0];
                                    event.currentTarget.value = "";
                                    void uploadReferenceFile(file, "audio", index);
                                  }}
                                />
                                <label
                                  className={`file-button ${uploadingRefs[`audio-${index}`] ? "loading" : ""}`}
                                  htmlFor={`audio-file-${index}`}
                                  aria-disabled={Boolean(uploadingRefs[`audio-${index}`])}
                                >
                                  {uploadingRefs[`audio-${index}`] ? <Loader2 size={15} className="spin" /> : <UploadCloud size={15} />}
                                  {uploadingRefs[`audio-${index}`] ? "Uploading" : "Choose audio file"}
                                </label>
                                <span className={`upload-status ${url ? "ready" : ""}`}>
                                  {url ? "Reference ready" : "No file selected"}
                                </span>
                              </div>
                              <div className="url-input">
                                <Link size={15} />
                                <input
                                  value={url}
                                  placeholder={`Uploaded fal URL or paste hosted audio ${index + 1}`}
                                  onChange={(event) => setAudioUrl(index, event.target.value)}
                                />
                                {url ? (
                                  <button type="button" onClick={() => setAudioUrl(index, "")} title="Clear URL">
                                    <X size={15} />
                                  </button>
                                ) : null}
                              </div>
                            </Field>
                          ))}
                        </div>
                      ) : null}

                      {settings.referenceMode === "image" ? (
                        <Field label="Image Reference" detail="Upload jpeg, png, or webp">
                          <div className="file-picker-row">
                            <input
                              id="image-file"
                              className="file-input"
                              type="file"
                              accept=".jpg,.jpeg,.png,.webp,image/jpeg,image/png,image/webp"
                              disabled={Boolean(uploadingRefs.image)}
                              onChange={(event) => {
                                const file = event.currentTarget.files?.[0];
                                event.currentTarget.value = "";
                                void uploadReferenceFile(file, "image");
                              }}
                            />
                            <label
                              className={`file-button ${uploadingRefs.image ? "loading" : ""}`}
                              htmlFor="image-file"
                              aria-disabled={Boolean(uploadingRefs.image)}
                            >
                              {uploadingRefs.image ? <Loader2 size={15} className="spin" /> : <UploadCloud size={15} />}
                              {uploadingRefs.image ? "Uploading" : "Choose image file"}
                            </label>
                            <span className={`upload-status ${settings.imageUrl ? "ready" : ""}`}>
                              {settings.imageUrl ? "Reference ready" : "No file selected"}
                            </span>
                          </div>
                          <div className="url-input">
                            <Image size={15} />
                            <input
                              value={settings.imageUrl}
                              placeholder="Uploaded fal URL or paste a hosted image"
                              onChange={(event) => patchSettings({ imageUrl: event.target.value })}
                            />
                            {settings.imageUrl ? (
                              <button type="button" onClick={() => patchSettings({ imageUrl: "" })} title="Clear URL">
                                <X size={15} />
                              </button>
                            ) : null}
                          </div>
                        </Field>
                      ) : null}

                      {uploadError ? (
                        <div className="inline-error compact" role="alert">
                          <AlertCircle size={17} />
                          {uploadError}
                        </div>
                      ) : null}
                    </div>

                    <div className="controls-grid">
                      <Field label="Output Format">
                        <select
                          value={settings.outputFormat}
                          onChange={(event) => patchSettings({ outputFormat: event.target.value as OutputFormat })}
                        >
                          <option value="mp3">MP3</option>
                          <option value="wav">WAV</option>
                          <option value="pcm">PCM</option>
                          <option value="ogg_opus">OGG Opus</option>
                        </select>
                      </Field>

                      <Field label="Sample Rate">
                        <select
                          value={settings.sampleRate}
                          onChange={(event) => patchSettings({ sampleRate: Number(event.target.value) as SampleRate })}
                        >
                          {[8000, 16000, 24000, 32000, 44100, 48000].map((rate) => (
                            <option key={rate} value={rate}>
                              {rate.toLocaleString()} Hz
                            </option>
                          ))}
                        </select>
                      </Field>

                      <RangeControl
                        label="Speed"
                        min={0.5}
                        max={2}
                        step={0.05}
                        value={settings.speed}
                        display={`${settings.speed.toFixed(2)}x`}
                        onChange={(speed) => patchSettings({ speed })}
                      />
                      <RangeControl
                        label="Volume"
                        min={0.5}
                        max={2}
                        step={0.05}
                        value={settings.volume}
                        display={`${settings.volume.toFixed(2)}x`}
                        onChange={(volume) => patchSettings({ volume })}
                      />
                      <RangeControl
                        label="Pitch"
                        min={-12}
                        max={12}
                        step={1}
                        value={settings.pitch}
                        display={`${settings.pitch > 0 ? "+" : ""}${settings.pitch} st`}
                        onChange={(pitch) => patchSettings({ pitch })}
                      />
                    </div>
                  </div>
                ) : null}
              </section>

              {generateError ? (
                <div className="inline-error" role="alert">
                  <AlertCircle size={17} />
                  {generateError}
                </div>
              ) : null}

              <div className="submit-row">
                <div className="request-summary">
                  <SlidersHorizontal size={17} />
                  <span>{settingsSummary.join(" · ")}</span>
                </div>
                <button className="generate-button" type="submit" disabled={!canGenerate}>
                  {isGenerating ? <Loader2 size={19} className="spin" /> : <AudioWaveform size={19} />}
                  {isGenerating ? "Generating" : "Generate Audio"}
                </button>
              </div>
            </form>

            <section className="history-panel" aria-label="Previous generations">
              <div className="history-head">
                <div className="section-title">
                  <History size={17} />
                  <div>
                    <h2>Generations</h2>
                    <p>{generations.length ? `${generations.length} saved locally` : "Your generated audio will appear here."}</p>
                  </div>
                </div>
                <div className="history-tools">
                  <div className="search-box">
                    <Search size={15} />
                    <input value={filter} onChange={(event) => setFilter(event.target.value)} placeholder="Search generations" />
                  </div>
                  <button
                    type="button"
                    className="icon-button"
                    title="Clear generation history"
                    disabled={!generations.length}
                    onClick={() => setGenerations([])}
                  >
                    <Trash2 size={17} />
                  </button>
                </div>
              </div>

              <div className="generation-list">
                {filteredGenerations.length ? (
                  filteredGenerations.map((generation) => {
                    const playback = playbackById[generation.id] || { currentTime: 0, duration: 0 };
                    const hasDuration = playback.duration > 0;
                    const isPlaying = playingId === generation.id;
                    const progress = hasDuration
                      ? Math.min((playback.currentTime / playback.duration) * 100, 100)
                      : 0;
                    const audioFacts = buildAudioFacts(generation, playback.duration);
                    const transport = getTransportControls(isPlaying);

                    return (
                    <article key={generation.id} className={`generation-row ${isPlaying ? "playing" : ""}`}>
                      <div className="transport-controls" aria-label={`${generation.title} playback controls`}>
                        <button
                          type="button"
                          className={`transport-button play ${isPlaying ? "" : "primary"}`}
                          onClick={() => togglePlayback(generation)}
                          title="Play audio"
                          aria-label={`Play ${generation.title}`}
                          disabled={transport.playDisabled}
                        >
                          <Play size={18} />
                        </button>
                        <button
                          type="button"
                          className={`transport-button pause ${isPlaying ? "primary" : ""}`}
                          onClick={() => pausePlayback(generation)}
                          title="Pause audio"
                          aria-label={`Pause ${generation.title}`}
                          disabled={transport.pauseDisabled}
                        >
                          <Pause size={18} />
                        </button>
                        <span>{transport.statusLabel}</span>
                      </div>
                      <div className="generation-main">
                        <div className="generation-title">
                          <strong>{generation.title}</strong>
                          <span>{formatDate(generation.createdAt)}</span>
                        </div>
                        <p>{generation.prompt}</p>
                        <audio
                          ref={(node) => {
                            audioRefs.current[generation.id] = node;
                          }}
                          preload="metadata"
                          src={generation.audio.url}
                          onLoadedMetadata={() => syncPlayback(generation.id)}
                          onDurationChange={() => syncPlayback(generation.id)}
                          onTimeUpdate={() => syncPlayback(generation.id)}
                          onPlay={() => {
                            setPlayingId(generation.id);
                            syncPlayback(generation.id);
                          }}
                          onPause={() => {
                            syncPlayback(generation.id);
                            setPlayingId((current) => (current === generation.id ? null : current));
                          }}
                          onEnded={() => {
                            syncPlayback(generation.id);
                            setPlayingId(null);
                          }}
                        />
                        <div className="player-console">
                          <Waveform seed={generation.id} active={isPlaying} />
                          <div className="playback-timeline">
                            <span className="timecode">{formatPlaybackTime(playback.currentTime)}</span>
                            <input
                              className="seek-slider"
                              type="range"
                              min={0}
                              max={playback.duration || 0}
                              step={0.1}
                              value={hasDuration ? Math.min(playback.currentTime, playback.duration) : 0}
                              disabled={!hasDuration}
                              aria-label={`Seek ${generation.title}`}
                              onChange={(event) => seekGeneration(generation.id, Number(event.target.value))}
                              style={{ "--progress": `${progress}%` } as CSSProperties}
                            />
                            <span className="timecode">{formatRemainingTime(playback.currentTime, playback.duration)}</span>
                          </div>
                        </div>
                        <div className="audio-facts" aria-label="Audio metadata">
                          {audioFacts.map((fact) => (
                            <span key={fact}>{fact}</span>
                          ))}
                        </div>
                      </div>
                      <div className="row-actions">
                        <a
                          href={generation.audio.url}
                          target="_blank"
                          rel="noreferrer"
                          title="Download audio"
                          aria-label={`Download ${generation.title}`}
                        >
                          <Download size={17} />
                        </a>
                        <button
                          type="button"
                          title="Regenerate with these settings"
                          aria-label={`Regenerate ${generation.title}`}
                          onClick={() => {
                            setSettings(generation.settings);
                            window.scrollTo({ top: 0, behavior: "smooth" });
                          }}
                        >
                          <RefreshCw size={17} />
                        </button>
                        <button
                          type="button"
                          title="Copy prompt"
                          aria-label={`Copy prompt for ${generation.title}`}
                          onClick={() => navigator.clipboard.writeText(generation.prompt).catch(() => undefined)}
                        >
                          <Copy size={17} />
                        </button>
                      </div>
                    </article>
                    );
                  })
                ) : (
                  <div className="empty-history">
                    <AudioWaveform size={34} />
                    <strong>No saved generations yet</strong>
                    <span>Generate audio once and this becomes a playback library with download, copy, and regenerate controls.</span>
                  </div>
                )}
              </div>
            </section>
          </section>

          <aside className="coach-panel" aria-label="Seed Audio Director">
            <div className="coach-head">
              <div className="section-title">
                <Bot size={18} />
                <div>
                  <h2>Audio Director</h2>
                  <p>
                    {config?.openAiConfigured
                      ? `OpenAI ${config.openAiModel} · ${config.openAiMode || config.openAiServiceTier || "default"}`
                      : "Local fallback until OPENAI_API_KEY is set"}
                  </p>
                </div>
              </div>
              <button className="icon-button" type="button" title="Clear chat" onClick={() => setCoachMessages([])}>
                <Trash2 size={16} />
              </button>
            </div>

            <div className="research-strip">
              <Wand2 size={16} />
              <span>Writes compact scripts with voices, ambience, effects, pacing, endings, and supported Seed Audio settings.</span>
            </div>

            <div className="coach-messages">
              {coachMessages.map((message) => {
                const directorOutput = message.role === "assistant" ? message.directorOutput : undefined;
                const promptPreview = directorOutput ? directorPromptPreview(directorOutput) : "";

                return (
                  <div key={message.id} className={`coach-message ${message.role}`}>
                    <div className="message-bubble">
                      {directorOutput?.title ? <strong className="director-title">{directorOutput.title}</strong> : null}
                      <p>{message.content}</p>
                      {promptPreview ? (
                        <div className="director-prompt-preview" aria-label="Generated Seed Audio prompt">
                          <strong>Seed prompt</strong>
                          <pre>{promptPreview}</pre>
                        </div>
                      ) : null}
                      <span>
                        {message.offline ? "local fallback · " : ""}
                        {formatDate(message.createdAt)}
                      </span>
                    </div>
                    {directorOutput?.ready ? (
                      <button type="button" onClick={() => applyDirectorOutput(directorOutput)}>
                        Use scene
                      </button>
                    ) : null}
                  </div>
                );
              })}
              {coachBusy ? (
                <div className="coach-message assistant">
                  <div className="message-bubble loading">
                    <Loader2 size={16} className="spin" />
                    Directing the scene
                  </div>
                </div>
              ) : null}
            </div>

            <div className="quick-actions">
              {quickCoachActions.map((action) => (
                <button type="button" key={action} onClick={() => void askCoach(action)}>
                  <Plus size={14} />
                  {action}
                </button>
              ))}
            </div>

            <form
              className="coach-input"
              onSubmit={(event) => {
                event.preventDefault();
                void askCoach();
              }}
            >
              <input
                value={coachInput}
                onChange={(event) => setCoachInput(event.target.value)}
                placeholder="Describe a scene, revision, or reference direction"
              />
              <button type="submit" disabled={!coachInput.trim() || coachBusy} title="Send message">
                {coachBusy ? <Loader2 size={17} className="spin" /> : <Send size={17} />}
              </button>
            </form>
          </aside>
        </div>
      </main>
    </div>
  );
}

export default App;
