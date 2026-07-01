export function titleFromPrompt(prompt: string) {
  const setting = prompt.match(/(?:^|\n)\s*SETTING:\s*([\s\S]*?)(?=\n\s*[A-Z][A-Z ]{2,}:|\n{2,}|$)/i)?.[1];
  const firstLine =
    setting ||
    prompt.split(/\r?\n/).find((line) => {
      const trimmed = line.trim();
      return trimmed && !isPromptBoilerplate(trimmed);
    }) ||
    "";
  const title = firstLine
    .replace(/^[A-Z][A-Z ]{2,}:\s+/, "")
    .replace(/^(create|generate|make|write)\s+/i, "")
    .replace(/\s+/g, " ")
    .trim();
  return title ? `${title.charAt(0).toUpperCase()}${title.slice(1)}`.slice(0, 80) : "Untitled scene";
}

export function generationDisplayTitle(title: string, prompt: string) {
  const cleanTitle = title.replace(/\s+/g, " ").trim();
  return cleanTitle && !isPromptBoilerplate(cleanTitle) ? cleanTitle.slice(0, 80) : titleFromPrompt(prompt);
}

export function generationPromptPreview(prompt: string, maxLength = 180) {
  const normalized = prompt.replace(/\s+/g, " ").trim();
  if (!normalized) return "No prompt description.";

  const setting = prompt.match(/(?:^|\n)\s*SETTING:\s*([\s\S]*?)(?=\n\s*[A-Z][A-Z ]{2,}:|\n{2,}|$)/i)?.[1];
  const scriptFree = setting || prompt.split(/\r?\n/).find((line) => {
    const trimmed = line.trim();
    return trimmed && !/^English-only output\b/i.test(trimmed) && !/^Use English\b/i.test(trimmed);
  }) || normalized;

  return truncatePreview(scriptFree.replace(/^(create|generate|make|write)\s+/i, "").replace(/\s+/g, " ").trim(), maxLength);
}

function isPromptBoilerplate(value: string) {
  return /^English-only output\b/i.test(value) || /^Use English\b/i.test(value) || /^SETTING:/i.test(value);
}

function truncatePreview(value: string, maxLength: number) {
  if (value.length <= maxLength) return value;
  return `${value.slice(0, Math.max(0, maxLength - 3)).trim()}...`;
}

export function formatDate(value: string) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  return new Intl.DateTimeFormat(undefined, {
    month: "short",
    day: "numeric",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
  }).format(date);
}

export function createId(prefix = "id") {
  return `${prefix}_${Math.random().toString(36).slice(2, 10)}`;
}
