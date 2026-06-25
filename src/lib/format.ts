export function titleFromPrompt(prompt: string) {
  const firstLine = prompt.split(/\r?\n/).find((line) => line.trim()) || "";
  const title = firstLine
    .replace(/^(create|generate|make|write)\s+/i, "")
    .replace(/\s+/g, " ")
    .trim();
  return title ? `${title.charAt(0).toUpperCase()}${title.slice(1)}`.slice(0, 80) : "Untitled scene";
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
