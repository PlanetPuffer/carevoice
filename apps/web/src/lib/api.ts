import type { ProblemDetail } from "./types";

const TOKEN_KEY = "carevoice.token";

export const tokenStore = {
  get: () => localStorage.getItem(TOKEN_KEY),
  set: (token: string) => localStorage.setItem(TOKEN_KEY, token),
  clear: () => localStorage.removeItem(TOKEN_KEY),
};

export class ApiError extends Error {
  readonly status: number;
  readonly title: string;
  readonly detail: string;
  readonly errors: Record<string, string>;

  constructor(status: number, title: string, detail: string, errors: Record<string, string> = {}) {
    super(detail || title);
    this.name = "ApiError";
    this.status = status;
    this.title = title;
    this.detail = detail;
    this.errors = errors;
  }
}

let onUnauthorized = () => window.location.assign("/login");

/** Lets the auth provider react to an expired session without a full page reload. */
export function setUnauthorizedHandler(handler: () => void) {
  onUnauthorized = handler;
}

export type ApiInit = RequestInit & { json?: unknown };

export async function api<T>(path: string, init: ApiInit = {}): Promise<T> {
  const { json, headers, body, ...rest } = init;
  const requestHeaders = new Headers(headers);
  requestHeaders.set("Accept", "application/json, application/problem+json");

  const token = tokenStore.get();
  if (token) requestHeaders.set("Authorization", `Bearer ${token}`);
  if (json !== undefined) requestHeaders.set("Content-Type", "application/json");

  let response: Response;
  try {
    response = await fetch(`/api${path}`, {
      ...rest,
      headers: requestHeaders,
      body: json !== undefined ? JSON.stringify(json) : body,
    });
  } catch {
    throw new ApiError(0, "Network error", "Could not reach CareVoice. Check your connection and try again.");
  }

  if (!response.ok) {
    const error = await toApiError(response);
    // A 401 without a token is a failed sign-in, which the form reports itself. A late 401 for a
    // token that has since been replaced (sign out, then in as someone else) must not end the new session.
    if (response.status === 401 && token && tokenStore.get() === token) {
      tokenStore.clear();
      onUnauthorized();
    }
    throw error;
  }

  if (response.status === 204 || response.headers.get("Content-Length") === "0") {
    return undefined as T;
  }
  return (await response.json()) as T;
}

async function toApiError(response: Response): Promise<ApiError> {
  let problem: ProblemDetail = {};
  if (response.headers.get("Content-Type")?.includes("json")) {
    problem = await response.json().catch(() => ({}));
  }
  return new ApiError(
    response.status,
    problem.title ?? (response.statusText || "Request failed"),
    problem.detail ?? "",
    problem.errors ?? {},
  );
}
