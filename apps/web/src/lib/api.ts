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

const JSON_ACCEPT = "application/json, application/problem+json";

function networkError() {
  return new ApiError(0, "Network error", "Could not reach CareVoice. Check your connection and try again.");
}

// A 401 without a token is a failed sign-in, which the form reports itself. A late 401 for a
// token that has since been replaced (sign out, then in as someone else) must not end the new session.
function handleUnauthorized(status: number, token: string | null) {
  if (status === 401 && token && tokenStore.get() === token) {
    tokenStore.clear();
    onUnauthorized();
  }
}

function toApiError(status: number, statusText: string, contentType: string | null, body: string) {
  let problem: ProblemDetail = {};
  if (contentType?.includes("json")) {
    try {
      problem = JSON.parse(body) as ProblemDetail;
    } catch {
      problem = {};
    }
  }
  return new ApiError(
    status,
    problem.title ?? (statusText || "Request failed"),
    problem.detail ?? "",
    problem.errors ?? {},
  );
}

async function request(path: string, init: ApiInit, accept: string): Promise<Response> {
  const { json, headers, body, ...rest } = init;
  const requestHeaders = new Headers(headers);
  requestHeaders.set("Accept", accept);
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
    throw networkError();
  }

  if (!response.ok) {
    const error = toApiError(
      response.status,
      response.statusText,
      response.headers.get("Content-Type"),
      await response.text().catch(() => ""),
    );
    handleUnauthorized(response.status, token);
    throw error;
  }
  return response;
}

export async function api<T>(path: string, init: ApiInit = {}): Promise<T> {
  const response = await request(path, init, JSON_ACCEPT);
  if (response.status === 204 || response.headers.get("Content-Length") === "0") {
    return undefined as T;
  }
  return (await response.json()) as T;
}

/** For authenticated binary resources (audio), which cannot be loaded by URL because they need the bearer token. */
export async function apiBlob(path: string, init: ApiInit = {}): Promise<Blob> {
  const response = await request(path, init, "*/*");
  return response.blob();
}

/** Reads the name a server gave an attachment, preferring the RFC 5987 `filename*` form. */
export function attachmentFilename(contentDisposition: string | null) {
  if (!contentDisposition) return null;
  const encoded = /filename\*\s*=\s*[^']*'[^']*'([^;]+)/i.exec(contentDisposition);
  if (encoded) {
    try {
      return decodeURIComponent(encoded[1].trim());
    } catch {
      // Fall through to the plain filename.
    }
  }
  const plain = /filename\s*=\s*("([^"]*)"|[^;]+)/i.exec(contentDisposition);
  return plain ? (plain[2] ?? plain[1]).trim() : null;
}

/** Downloads an authenticated file attachment along with the filename the server chose. */
export async function apiFile(path: string, init: ApiInit = {}): Promise<{ blob: Blob; filename: string | null }> {
  const response = await request(path, init, "*/*");
  return { blob: await response.blob(), filename: attachmentFilename(response.headers.get("Content-Disposition")) };
}

type UploadOptions = {
  /** Called with the fraction sent so far, from 0 to 1. */
  onProgress?: (fraction: number) => void;
};

/** POSTs multipart form data. Uses XMLHttpRequest because fetch cannot report upload progress. */
export function upload<T>(path: string, form: FormData, { onProgress }: UploadOptions = {}): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open("POST", `/api${path}`);
    xhr.setRequestHeader("Accept", JSON_ACCEPT);
    const token = tokenStore.get();
    if (token) xhr.setRequestHeader("Authorization", `Bearer ${token}`);

    xhr.upload.onprogress = (event) => {
      if (event.lengthComputable && event.total > 0) onProgress?.(event.loaded / event.total);
    };
    xhr.onerror = () => reject(networkError());
    xhr.onload = () => {
      if (xhr.status >= 200 && xhr.status < 300) {
        try {
          resolve((xhr.responseText ? JSON.parse(xhr.responseText) : undefined) as T);
        } catch {
          reject(new ApiError(xhr.status, "Unexpected response", "The server sent a response CareVoice could not read."));
        }
        return;
      }
      const error = toApiError(xhr.status, xhr.statusText, xhr.getResponseHeader("Content-Type"), xhr.responseText);
      handleUnauthorized(xhr.status, token);
      reject(error);
    };
    xhr.send(form);
  });
}
