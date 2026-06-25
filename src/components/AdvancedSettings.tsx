import { ChevronDown, SlidersHorizontal } from "lucide-react";
import {
  DEFAULT_OUTPUT_FORMAT,
  DEFAULT_SAMPLE_RATE,
  SEED_AUDIO_VOICE_OPTIONS,
  SUPPORTED_OUTPUT_FORMATS,
  SUPPORTED_SAMPLE_RATES,
} from "../../shared/seedAudioSpec";
import type { OutputFormat, SampleRate, SeedAudioSettings } from "../types";
import { ReferencePicker } from "./ReferencePicker";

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
    <label className="field range-field">
      <span>{label}</span>
      <strong>{display}</strong>
      <input type="range" min={min} max={max} step={step} value={value} onChange={(event) => onChange(Number(event.target.value))} />
    </label>
  );
}

export function AdvancedSettings({
  open,
  settings,
  uploadingRefs,
  uploadError,
  onToggle,
  onPatchSettings,
  onReferenceModeChange,
  onAudioUrlChange,
  onUpload,
}: {
  open: boolean;
  settings: SeedAudioSettings;
  uploadingRefs: Record<string, boolean>;
  uploadError: string;
  onToggle: () => void;
  onPatchSettings: (patch: Partial<SeedAudioSettings>) => void;
  onReferenceModeChange: (mode: SeedAudioSettings["referenceMode"]) => void;
  onAudioUrlChange: (index: number, value: string) => void;
  onUpload: (file: File | undefined, kind: "audio" | "image", index?: number) => void;
}) {
  const voices = [{ id: "", label: "Auto voice", meta: "Let Seed Audio choose" }, ...SEED_AUDIO_VOICE_OPTIONS];
  const selectedVoice = voices.find((voice) => voice.id === settings.voice) || voices[0];

  return (
    <section className="advanced-shell">
      <button className="advanced-toggle" type="button" aria-expanded={open} onClick={onToggle}>
        <span>
          <SlidersHorizontal size={17} />
          Advanced settings
        </span>
        <small>
          {selectedVoice.label}, {settings.outputFormat || DEFAULT_OUTPUT_FORMAT}, {settings.sampleRate || DEFAULT_SAMPLE_RATE} Hz
        </small>
        <ChevronDown size={18} className={open ? "open" : ""} />
      </button>

      {open ? (
        <div className="advanced-panel">
          <div className="controls-grid">
            <label className="field">
              <span>Voice</span>
              <select value={settings.voice} onChange={(event) => onPatchSettings({ voice: event.target.value })}>
                {voices.map((voice) => (
                  <option key={voice.id || "auto"} value={voice.id}>
                    {voice.label} {voice.id ? `- ${voice.meta}` : ""}
                  </option>
                ))}
              </select>
            </label>
            <label className="field">
              <span>Output format</span>
              <select
                value={settings.outputFormat}
                onChange={(event) => onPatchSettings({ outputFormat: event.target.value as OutputFormat })}
              >
                {SUPPORTED_OUTPUT_FORMATS.map((format) => (
                  <option key={format} value={format}>
                    {format.toUpperCase()}
                  </option>
                ))}
              </select>
            </label>
            <label className="field">
              <span>Sample rate</span>
              <select
                value={settings.sampleRate}
                onChange={(event) => onPatchSettings({ sampleRate: Number(event.target.value) as SampleRate })}
              >
                {SUPPORTED_SAMPLE_RATES.map((rate) => (
                  <option key={rate} value={rate}>
                    {rate.toLocaleString()} Hz
                  </option>
                ))}
              </select>
            </label>
            <RangeControl label="Speed" min={0.5} max={2} step={0.05} value={settings.speed} display={`${settings.speed.toFixed(2)}x`} onChange={(speed) => onPatchSettings({ speed })} />
            <RangeControl label="Volume" min={0.5} max={2} step={0.05} value={settings.volume} display={`${settings.volume.toFixed(2)}x`} onChange={(volume) => onPatchSettings({ volume })} />
            <RangeControl label="Pitch" min={-12} max={12} step={1} value={settings.pitch} display={`${settings.pitch > 0 ? "+" : ""}${settings.pitch} st`} onChange={(pitch) => onPatchSettings({ pitch })} />
          </div>
          <ReferencePicker
            settings={settings}
            uploadingRefs={uploadingRefs}
            uploadError={uploadError}
            onReferenceModeChange={onReferenceModeChange}
            onAudioUrlChange={onAudioUrlChange}
            onImageUrlChange={(imageUrl) => onPatchSettings({ imageUrl })}
            onUpload={onUpload}
          />
        </div>
      ) : null}
    </section>
  );
}
