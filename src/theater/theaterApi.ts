import type { StartTheaterFromUploadInput, StartTheaterFromUrlInput, TheaterJob } from "./types";

async function readJson<T>(response: Response): Promise<T> {
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error((data as { error?: string }).error || `Request failed with ${response.status}`);
  return data as T;
}

export async function listTheaterJobs() {
  const response = await fetch("/api/theater/jobs");
  return readJson<{ jobs: TheaterJob[] }>(response);
}

export async function getTheaterJob(id: string) {
  const response = await fetch(`/api/theater/jobs/${encodeURIComponent(id)}`);
  return readJson<TheaterJob>(response);
}

export async function startTheaterJobFromUrl(input: StartTheaterFromUrlInput) {
  const response = await fetch("/api/theater/jobs/from-url", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(input),
  });
  return readJson<TheaterJob>(response);
}

export async function startTheaterJobFromUpload(input: StartTheaterFromUploadInput) {
  const body = new FormData();
  body.append("audio", input.audio);
  body.append("title", input.title);
  body.append("prompt", input.prompt || "");
  body.append("orientation", input.orientation);
  body.append("imageQuality", input.imageQuality);
  body.append("theaterStyle", input.theaterStyle);
  body.append("sceneCount", String(input.sceneCount));

  const response = await fetch("/api/theater/jobs/from-upload", {
    method: "POST",
    body,
  });
  return readJson<TheaterJob>(response);
}
