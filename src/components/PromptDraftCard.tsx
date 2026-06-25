import { CheckCircle2, Copy, Wand2 } from "lucide-react";
import type { SeedAudioDirectorOutput } from "../types";

export function PromptDraftCard({ output, onApply }: { output: SeedAudioDirectorOutput; onApply: () => void }) {
  return (
    <div className="draft-card">
      <div className="draft-card-head">
        <div>
          <strong>{output.title || "Seed Audio prompt"}</strong>
          <span>{output.seed_prompt.length} chars</span>
        </div>
        <span className="validation-pill ready">
          <CheckCircle2 size={14} />
          Ready
        </span>
      </div>
      <pre>{output.seed_prompt}</pre>
      <div className="draft-actions">
        <button type="button" onClick={() => navigator.clipboard.writeText(output.seed_prompt).catch(() => undefined)}>
          <Copy size={16} />
          Copy
        </button>
        <button type="button" className="primary" onClick={onApply}>
          <Wand2 size={16} />
          Apply
        </button>
      </div>
    </div>
  );
}
