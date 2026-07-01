import { AudioWaveform, Moon, Sun, CheckCircle2, AlertCircle } from "lucide-react";
import type { ThemeMode } from "../hooks/useLocalTheme";

type Config = {
  falConfigured: boolean;
  openAiConfigured: boolean;
  modelId: string;
  dataDirReady?: boolean;
};

function StatusBadge({ ok, label }: { ok: boolean; label: string }) {
  return (
    <span className={`status-badge ${ok ? "ready" : "missing"}`}>
      {ok ? <CheckCircle2 size={14} /> : <AlertCircle size={14} />}
      {label}
    </span>
  );
}

export function Header({
  config,
  theme,
  onToggleTheme,
}: {
  config: Config | null;
  theme: ThemeMode;
  onToggleTheme: () => void;
}) {
  return (
    <header className="topbar">
      <div>
        <div className="title-row">
          <AudioWaveform size={24} />
          <h1>SceneMaker</h1>
        </div>
        <p>{config?.modelId || "bytedance/seed-audio-1.0"}</p>
      </div>
      <div className="status-group" aria-label="Configuration status">
        <button
          className="theme-toggle"
          type="button"
          onClick={onToggleTheme}
          title={theme === "dark" ? "Switch to light mode" : "Switch to dark mode"}
          aria-label={theme === "dark" ? "Switch to light mode" : "Switch to dark mode"}
        >
          {theme === "dark" ? <Sun size={15} /> : <Moon size={15} />}
          <span>{theme === "dark" ? "Light" : "Dark"}</span>
        </button>
        <StatusBadge ok={Boolean(config?.falConfigured)} label="fal" />
        <StatusBadge ok={Boolean(config?.openAiConfigured)} label="OpenAI" />
        <StatusBadge ok={Boolean(config?.dataDirReady)} label="Local data" />
      </div>
    </header>
  );
}
