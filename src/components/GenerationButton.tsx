import { AudioWaveform, Loader2 } from "lucide-react";

export function GenerationButton({
  disabled,
  loading,
  onClick,
}: {
  disabled: boolean;
  loading: boolean;
  onClick: () => void;
}) {
  return (
    <button className="generate-button" type="button" aria-label="Generate audio" disabled={disabled} onClick={onClick}>
      {loading ? <Loader2 size={19} className="spin" /> : <AudioWaveform size={19} />}
      {loading ? "Generating" : "Generate"}
    </button>
  );
}
