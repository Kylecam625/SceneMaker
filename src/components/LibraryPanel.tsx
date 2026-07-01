import { History, Search, Trash2 } from "lucide-react";
import type { Generation } from "../types";
import { GenerationCard } from "./GenerationCard";

export function libraryEmptyMessage(totalCount: number, filter: string) {
  if (totalCount > 0 && filter.trim()) {
    return {
      title: "No matching generations",
      detail: "Try a different search term.",
    };
  }

  return {
    title: "No saved generations yet",
    detail: "Generate audio once and it will persist here from local disk.",
  };
}

export function LibraryPanel({
  generations,
  totalCount,
  filter,
  onFilterChange,
  onReuse,
  onDelete,
  onClear,
}: {
  generations: Generation[];
  totalCount: number;
  filter: string;
  onFilterChange: (value: string) => void;
  onReuse: (generation: Generation) => void;
  onDelete: (id: string) => void;
  onClear: () => void;
}) {
  const emptyMessage = libraryEmptyMessage(totalCount, filter);

  return (
    <section className="library-panel" aria-label="Local Library">
      <div className="panel-head">
        <div className="section-title">
          <History size={17} />
          <div>
            <h2>Library</h2>
            <p>{totalCount ? `${totalCount} saved locally` : "Generated audio will appear here."}</p>
          </div>
        </div>
        <button type="button" className="icon-button" title="Clear library" disabled={!totalCount} onClick={onClear}>
          <Trash2 size={17} />
        </button>
      </div>
      <label className="search-box">
        <Search size={15} />
        <input value={filter} onChange={(event) => onFilterChange(event.target.value)} placeholder="Search library" />
      </label>
      <div className="generation-list">
        {generations.length ? (
          generations.map((generation) => (
            <GenerationCard key={generation.id} generation={generation} onReuse={onReuse} onDelete={onDelete} />
          ))
        ) : (
          <div className="empty-history">
            <strong>{emptyMessage.title}</strong>
            <span>{emptyMessage.detail}</span>
          </div>
        )}
      </div>
    </section>
  );
}
