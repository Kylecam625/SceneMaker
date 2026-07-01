import { AlertCircle, CheckCircle2, Copy, Loader2, MoreHorizontal } from "lucide-react";
import { SEED_AUDIO_PROMPT_MAX_CHARACTERS } from "../../shared/seedAudioSpec";
import type { SeedAudioDraftValidation } from "../types";
import { GenerationButton } from "./GenerationButton";

export function PromptEditor({
  prompt,
  validation,
  validationBusy,
  generateDisabled,
  generating,
  error,
  onPromptChange,
  onValidate,
  onGenerate,
}: {
  prompt: string;
  validation: SeedAudioDraftValidation | null;
  validationBusy: boolean;
  generateDisabled: boolean;
  generating: boolean;
  error: string;
  onPromptChange: (prompt: string) => void;
  onValidate: () => void;
  onGenerate: () => void;
}) {
  const tooLong = prompt.length > SEED_AUDIO_PROMPT_MAX_CHARACTERS;
  const ok = validation ? validation.ok : prompt.trim().length > 0 && !tooLong;

  return (
    <section className="prompt-panel" aria-label="Seed Prompt">
      <div className="panel-head">
        <div className="section-title">
          <div>
            <h2>Seed Prompt</h2>
            <p>{prompt.length} / {SEED_AUDIO_PROMPT_MAX_CHARACTERS} characters</p>
          </div>
        </div>
        <span className={`validation-pill ${ok ? "ready" : "missing"}`}>
          {ok ? <CheckCircle2 size={14} /> : <AlertCircle size={14} />}
          {ok ? "Ready" : "Needs work"}
        </span>
      </div>

      <textarea
        aria-label="Seed Prompt text"
        value={prompt}
        maxLength={SEED_AUDIO_PROMPT_MAX_CHARACTERS}
        spellCheck
        onChange={(event) => onPromptChange(event.target.value)}
      />

      {validation?.errors.length ? (
        <div className="inline-error" role="alert">
          <AlertCircle size={17} />
          {validation.errors.join(" ")}
        </div>
      ) : null}
      {validation?.warnings.length ? <p className="validation-note">{validation.warnings.join(" ")}</p> : null}
      {error ? (
        <div className="inline-error" role="alert">
          <AlertCircle size={17} />
          {error}
        </div>
      ) : null}

      <div className="prompt-actions compact-actions">
        <details className="action-menu">
          <summary>
            <MoreHorizontal size={16} />
            Tools
          </summary>
          <div className="action-menu-panel">
            <button type="button" onClick={() => navigator.clipboard.writeText(prompt).catch(() => undefined)} disabled={!prompt.trim()}>
              <Copy size={16} />
              Copy
            </button>
            <button type="button" onClick={onValidate} disabled={!prompt.trim() || validationBusy}>
              {validationBusy ? <Loader2 size={16} className="spin" /> : <CheckCircle2 size={16} />}
              Validate
            </button>
          </div>
        </details>
        <GenerationButton disabled={generateDisabled} loading={generating} onClick={onGenerate} />
      </div>
    </section>
  );
}
