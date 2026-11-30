export const API_BASE: string = import.meta.env.VITE_API_BASE_URL ?? "http://localhost:8000/api/v1";

export type FieldIssue = { field: string; message: string };

export class ApiError extends Error {
  constructor(
    message: string,
    readonly status: number,
    readonly code: string,
    readonly fields: FieldIssue[] = [],
  ) {
    super(message);
  }
}

/** Fetch JSON from the API. Network failures and error bodies become ApiError with a plain-language message. */
export async function api<T>(path: string, init?: RequestInit & { json?: unknown }): Promise<T> {
  const { json, ...rest } = init ?? {};
  const headers = new Headers(rest.headers);
  if (json !== undefined) headers.set("Content-Type", "application/json");
  let response: Response;
  try {
    response = await fetch(`${API_BASE}${path}`, {
      ...rest,
      headers,
      body: json !== undefined ? JSON.stringify(json) : rest.body,
    });
  } catch {
    throw new ApiError("Could not reach the search service", 0, "NETWORK");
  }
  if (!response.ok) {
    const body = await response.json().catch(() => ({}));
    const error = body?.error ?? {};
    throw new ApiError(
      error.message ?? "The search service returned an error",
      response.status,
      error.code ?? "HTTP_" + response.status,
      error.fields ?? [],
    );
  }
  return (await response.json()) as T;
}
