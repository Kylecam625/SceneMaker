export function apiErrorMessage(error: unknown) {
  return error instanceof Error ? error.message : "Something went wrong.";
}

async function readResponse<T>(response: Response): Promise<T> {
  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new Error(data.error || `Request failed with ${response.status}`);
  }
  return data as T;
}

export async function getJson<T>(url: string) {
  return readResponse<T>(await fetch(url));
}

export async function postJson<T>(url: string, body: unknown) {
  return readResponse<T>(
    await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    }),
  );
}

export async function deleteJson<T>(url: string) {
  return readResponse<T>(await fetch(url, { method: "DELETE" }));
}
