import { useEffect, useMemo, useState } from "react";
import type { Generation } from "../types";
import { deleteJson, getJson } from "../lib/api";

export function useGenerationLibrary() {
  const [generations, setGenerations] = useState<Generation[]>([]);
  const [filter, setFilter] = useState("");

  async function loadGenerations() {
    const data = await getJson<{ generations: Generation[] }>("/api/generations");
    setGenerations(Array.isArray(data.generations) ? data.generations : []);
  }

  useEffect(() => {
    void loadGenerations().catch(() => setGenerations([]));
  }, []);

  const filteredGenerations = useMemo(() => {
    const query = filter.trim().toLowerCase();
    if (!query) return generations;
    return generations.filter((generation) =>
      [generation.title, generation.prompt, generation.settings.outputFormat].join(" ").toLowerCase().includes(query),
    );
  }, [filter, generations]);

  function addGeneration(generation: Generation) {
    setGenerations((current) => [generation, ...current.filter((entry) => entry.id !== generation.id)].slice(0, 50));
  }

  async function deleteGeneration(id: string) {
    await deleteJson<{ ok: boolean }>(`/api/generations/${encodeURIComponent(id)}`);
    setGenerations((current) => current.filter((generation) => generation.id !== id));
  }

  async function clearGenerations() {
    const current = generations;
    setGenerations([]);
    await Promise.all(
      current.map((generation) =>
        deleteJson<{ ok: boolean }>(`/api/generations/${encodeURIComponent(generation.id)}`).catch(() => undefined),
      ),
    );
  }

  return {
    generations,
    filteredGenerations,
    filter,
    setFilter,
    addGeneration,
    deleteGeneration,
    clearGenerations,
    reloadGenerations: loadGenerations,
  };
}
