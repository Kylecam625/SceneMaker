import { AudioWaveform, Image, Link, Loader2, Radio, UploadCloud, X } from "lucide-react";
import type { ReferenceMode, SeedAudioSettings } from "../types";

export function ReferencePicker({
  settings,
  uploadingRefs,
  uploadError,
  onReferenceModeChange,
  onAudioUrlChange,
  onImageUrlChange,
  onUpload,
}: {
  settings: SeedAudioSettings;
  uploadingRefs: Record<string, boolean>;
  uploadError: string;
  onReferenceModeChange: (mode: ReferenceMode) => void;
  onAudioUrlChange: (index: number, value: string) => void;
  onImageUrlChange: (value: string) => void;
  onUpload: (file: File | undefined, kind: "audio" | "image", index?: number) => void;
}) {
  return (
    <div className="reference-panel">
      <div className="segmented" role="group" aria-label="Reference source">
        {(["none", "audio", "image"] as ReferenceMode[]).map((mode) => (
          <button
            key={mode}
            type="button"
            className={settings.referenceMode === mode ? "selected" : ""}
            onClick={() => onReferenceModeChange(mode)}
          >
            {mode === "none" ? <Radio size={15} /> : mode === "audio" ? <AudioWaveform size={15} /> : <Image size={15} />}
            {mode}
          </button>
        ))}
      </div>

      {settings.referenceMode === "audio" ? (
        <div className="reference-grid">
          {settings.audioUrls.map((url, index) => (
            <label key={index} className="field">
              <span>@Audio{index + 1}</span>
              <div className="file-picker-row">
                <input
                  id={`audio-file-${index}`}
                  className="file-input"
                  type="file"
                  accept=".wav,.mp3,.pcm,.ogg,.opus,audio/*"
                  disabled={Boolean(uploadingRefs[`audio-${index}`])}
                  onChange={(event) => {
                    const file = event.currentTarget.files?.[0];
                    event.currentTarget.value = "";
                    onUpload(file, "audio", index);
                  }}
                />
                <label className="file-button" htmlFor={`audio-file-${index}`}>
                  {uploadingRefs[`audio-${index}`] ? <Loader2 size={15} className="spin" /> : <UploadCloud size={15} />}
                  {uploadingRefs[`audio-${index}`] ? "Uploading" : "Choose file"}
                </label>
              </div>
              <div className="url-input">
                <Link size={15} />
                <input value={url} placeholder={`Audio URL ${index + 1}`} onChange={(event) => onAudioUrlChange(index, event.target.value)} />
                {url ? (
                  <button type="button" onClick={() => onAudioUrlChange(index, "")} title="Clear URL">
                    <X size={15} />
                  </button>
                ) : null}
              </div>
            </label>
          ))}
        </div>
      ) : null}

      {settings.referenceMode === "image" ? (
        <label className="field">
          <span>Image reference</span>
          <div className="file-picker-row">
            <input
              id="image-file"
              className="file-input"
              type="file"
              accept=".jpg,.jpeg,.png,.webp,image/*"
              disabled={Boolean(uploadingRefs.image)}
              onChange={(event) => {
                const file = event.currentTarget.files?.[0];
                event.currentTarget.value = "";
                onUpload(file, "image");
              }}
            />
            <label className="file-button" htmlFor="image-file">
              {uploadingRefs.image ? <Loader2 size={15} className="spin" /> : <UploadCloud size={15} />}
              {uploadingRefs.image ? "Uploading" : "Choose image"}
            </label>
          </div>
          <div className="url-input">
            <Image size={15} />
            <input value={settings.imageUrl} placeholder="Image URL" onChange={(event) => onImageUrlChange(event.target.value)} />
            {settings.imageUrl ? (
              <button type="button" onClick={() => onImageUrlChange("")} title="Clear URL">
                <X size={15} />
              </button>
            ) : null}
          </div>
        </label>
      ) : null}

      {uploadError ? <p className="inline-error compact">{uploadError}</p> : null}
    </div>
  );
}
