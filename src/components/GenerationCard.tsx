import { Copy, Download, MoreHorizontal, RefreshCw, Trash2 } from "lucide-react";
import type { Generation } from "../types";
import { generationDownloadHref, generationDownloadName } from "../lib/downloads";
import { formatDate, generationDisplayTitle, generationPromptPreview } from "../lib/format";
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
  const downloadHref = generationDownloadHref(generation);
  const downloadName = generationDownloadName(generation);
  const displayTitle = generationDisplayTitle(generation.title, generation.prompt);

  return (
    <article className="generation-card">
      <div className="generation-title">
        <div>
          <strong>{displayTitle}</strong>
          <span>{formatDate(generation.createdAt)}</span>
        </div>
        <a href={downloadHref} download={downloadName} title="Download audio" aria-label={`Download ${displayTitle}`}>
          <Download size={17} />
        </a>
      </div>
      <p>{generationPromptPreview(generation.prompt)}</p>
      <AudioPlayer generation={generation} />
      <details className="action-menu card-menu">
        <summary>
          <MoreHorizontal size={16} />
          More
        </summary>
        <div className="action-menu-panel">
          <a href={downloadHref} download={downloadName} title="Download audio" data-testid={`download-generation-${generation.id}`}>
            <Download size={16} />
            Download
          </a>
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
      </details>
    </article>
  );
}
