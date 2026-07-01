import { useEffect, useState } from "react";
import { AudioWaveform, Clapperboard } from "lucide-react";
import {
  DEFAULT_OUTPUT_FORMAT,
  DEFAULT_SAMPLE_RATE,
  SEED_AUDIO_MODEL_ID,
  SEED_AUDIO_PROMPT_MAX_CHARACTERS,
} from "../shared/seedAudioSpec";
import { AdvancedSettings } from "./components/AdvancedSettings";
import { AppShell } from "./components/AppShell";
import { ChatPanel } from "./components/ChatPanel";
import { Header } from "./components/Header";
import { LibraryPanel } from "./components/LibraryPanel";
import { PromptEditor } from "./components/PromptEditor";
import { useChat } from "./hooks/useChat";
import { useGenerationLibrary } from "./hooks/useGenerationLibrary";
import { useLocalTheme } from "./hooks/useLocalTheme";
import { applyDirectorOutputToSettings } from "./director";
import { apiErrorMessage, getJson, postJson } from "./lib/api";
import { TheaterMode } from "./theater/TheaterMode";
import type {
  Generation,
  ReferenceMode,
  SeedAudioDirectorOutput,
  SeedAudioDraftValidation,
  SeedAudioSettings,
} from "./types";

type ConfigResponse = {
  falConfigured: boolean;
  openAiConfigured: boolean;
  modelId: string;
  openAiModel: string;
  dataDirReady?: boolean;
};

type ValidateDraftResponse = SeedAudioDraftValidation & {
  normalizedPrompt: string;
};

type AppPage = "generate" | "theater";

const initialSettings: SeedAudioSettings = {
  prompt:
    "Generate a short English-language suspense radio drama in a late-night convenience store. Rain taps on the glass, a tired detective speaks close to the mic in English, and distant thunder rolls under the dialogue.",
  voice: "",
  referenceMode: "none",
  audioUrls: ["", "", ""],
  imageUrl: "",
  outputFormat: DEFAULT_OUTPUT_FORMAT,
  sampleRate: DEFAULT_SAMPLE_RATE,
  speed: 1,
  volume: 1,
  pitch: 0,
};

function App() {
  const { theme, toggleTheme } = useLocalTheme();
  const [settings, setSettings] = useState<SeedAudioSettings>(initialSettings);
  const [config, setConfig] = useState<ConfigResponse | null>(null);
  const [isGenerating, setIsGenerating] = useState(false);
  const [generateError, setGenerateError] = useState("");
  const [validation, setValidation] = useState<SeedAudioDraftValidation | null>(null);
  const [validationBusy, setValidationBusy] = useState(false);
  const [uploadError, setUploadError] = useState("");
  const [uploadingRefs, setUploadingRefs] = useState<Record<string, boolean>>({});
  const [advancedOpen, setAdvancedOpen] = useState(false);
  const [activePage, setActivePage] = useState<AppPage>("generate");

  const chat = useChat(settings);
  const library = useGenerationLibrary();

  useEffect(() => {
    getJson<ConfigResponse>("/api/config")
      .then(setConfig)
      .catch(() =>
        setConfig({
          falConfigured: false,
          openAiConfigured: false,
          modelId: SEED_AUDIO_MODEL_ID,
          openAiModel: "unknown",
          dataDirReady: false,
        }),
      );
  }, []);

  const isReferenceUploading = Object.values(uploadingRefs).some(Boolean);
  const promptReady =
    settings.prompt.trim().length > 0 &&
    settings.prompt.length <= SEED_AUDIO_PROMPT_MAX_CHARACTERS &&
    validation?.ok !== false;
  const canGenerate = promptReady && !isGenerating && !isReferenceUploading;

  function patchSettings(patch: Partial<SeedAudioSettings>) {
    setSettings((current) => ({ ...current, ...patch }));
    setValidation(null);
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
    setValidation(null);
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
        patchSettings({ referenceMode: "image", imageUrl: data.url, audioUrls: ["", "", ""] });
      }
    } catch (error) {
      setUploadError(apiErrorMessage(error));
    } finally {
      setUploadingRefs((current) => ({ ...current, [uploadKey]: false }));
    }
  }

  async function validatePrompt() {
    setValidationBusy(true);
    try {
      const result = await postJson<ValidateDraftResponse>("/api/validate-draft", {
        seed_prompt: settings.prompt,
        settings,
      });
      setValidation(result);
      if (result.normalizedPrompt && result.normalizedPrompt !== settings.prompt && result.ok) {
        setSettings((current) => ({ ...current, prompt: result.normalizedPrompt }));
      }
    } catch (error) {
      setValidation({
        ok: false,
        character_count: settings.prompt.length,
        max_characters: SEED_AUDIO_PROMPT_MAX_CHARACTERS,
        warnings: [],
        errors: [apiErrorMessage(error)],
      });
    } finally {
      setValidationBusy(false);
    }
  }

  async function generateAudio() {
    if (!canGenerate) return;
    setIsGenerating(true);
    setGenerateError("");
    try {
      const result = await postJson<{ generation: Generation }>("/api/generate", settings);
      library.addGeneration(result.generation);
    } catch (error) {
      setGenerateError(apiErrorMessage(error));
    } finally {
      setIsGenerating(false);
    }
  }

  function applyDraft(output: SeedAudioDirectorOutput) {
    setSettings((current) => applyDirectorOutputToSettings(current, output));
    setValidation({
      ok: true,
      character_count: output.seed_prompt.length,
      max_characters: SEED_AUDIO_PROMPT_MAX_CHARACTERS,
      warnings: [],
      errors: [],
    });
  }

  function reuseGeneration(generation: Generation) {
    setSettings(generation.settings);
    setValidation(null);
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  return (
    <AppShell>
      <Header config={config} theme={theme} onToggleTheme={toggleTheme} />
      <nav className="page-switcher" aria-label="SceneMaker pages">
        <button
          className={activePage === "generate" ? "selected" : ""}
          type="button"
          onClick={() => setActivePage("generate")}
        >
          <AudioWaveform size={16} />
          Generate
        </button>
        <button
          className={activePage === "theater" ? "selected" : ""}
          type="button"
          onClick={() => setActivePage("theater")}
        >
          <Clapperboard size={16} />
          Theater
        </button>
      </nav>
      {activePage === "generate" ? (
        <main className="studio">
          <div className="main-grid">
            <ChatPanel
              messages={chat.messages}
              busy={chat.busy}
              onSend={chat.sendMessage}
              onReset={chat.resetChat}
              onApplyDraft={applyDraft}
              referenceMode={settings.referenceMode}
              imageUrl={settings.imageUrl}
              uploadingImage={Boolean(uploadingRefs.image)}
              uploadError={uploadError}
              onAttachImage={(file) => void uploadReferenceFile(file, "image")}
              onClearImage={() => patchSettings({ referenceMode: "none", imageUrl: "" })}
            />
            <aside className="side-stack">
              <PromptEditor
                prompt={settings.prompt}
                validation={validation}
                validationBusy={validationBusy}
                generateDisabled={!canGenerate}
                generating={isGenerating}
                error={generateError}
                onPromptChange={(prompt) => patchSettings({ prompt })}
                onValidate={() => void validatePrompt()}
                onGenerate={() => void generateAudio()}
              />
              <AdvancedSettings
                open={advancedOpen}
                settings={settings}
                uploadingRefs={uploadingRefs}
                uploadError={uploadError}
                onToggle={() => setAdvancedOpen((current) => !current)}
                onPatchSettings={patchSettings}
                onReferenceModeChange={selectReferenceMode}
                onAudioUrlChange={setAudioUrl}
                onUpload={(file, kind, index) => void uploadReferenceFile(file, kind, index)}
              />
              <LibraryPanel
                generations={library.filteredGenerations}
                totalCount={library.generations.length}
                filter={library.filter}
                onFilterChange={library.setFilter}
                onReuse={reuseGeneration}
                onDelete={(id) => void library.deleteGeneration(id)}
                onClear={() => void library.clearGenerations()}
              />
            </aside>
          </div>
        </main>
      ) : (
        <main className="studio">
          <TheaterMode generations={library.generations} openAiConfigured={Boolean(config?.openAiConfigured)} />
        </main>
      )}
    </AppShell>
  );
}

export default App;
