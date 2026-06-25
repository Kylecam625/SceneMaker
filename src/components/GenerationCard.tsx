import { Copy, Download, RefreshCw, Trash2 } from "lucide-react";
import type { Generation } from "../types";
import { formatDate } from "../lib/format";
import { AudioPlayer } from "./AudioPlayer";

export function GenerationCard({
  generation,
  onReuse,
  onDelete,
}: {
  generation: Generation;
  onReuse: (generation: Generation) => void;
  onDelete: (id: string) => void;
}) {
  return (
    <article className="generation-card">
      <div className="generation-title">
        <div>
          <strong>{generation.title}</strong>
          <span>{formatDate(generation.createdAt)}</span>
        </div>
        <a href={generation.audio.downloadUrl || generation.audio.url} title="Download audio" aria-label={`Download ${generation.title}`}>
          <Download size={17} />
        </a>
      </div>
      <p>{generation.prompt}</p>
      <AudioPlayer generation={generation} />
      <div className="row-actions">
        <button type="button" onClick={() => onReuse(generation)}>
          <RefreshCw size={16} />
          Reuse
        </button>
        <button type="button" onClick={() => navigator.clipboard.writeText(generation.prompt).catch(() => undefined)}>
          <Copy size={16} />
          Copy
        </button>
        <button type="button" onClick={() => onDelete(generation.id)}>
          <Trash2 size={16} />
          Delete
        </button>
      </div>
    </article>
  );
}
