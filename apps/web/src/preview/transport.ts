import type { Transport } from "@/lib/transport";
import { createBackend, type FakeResponse } from "./backend";
import { samples, seed } from "./fixtures";
import { createState, type State } from "./state";

// Session storage only: the preview forgets everything when the tab closes.
const STORAGE_KEY = "carevoice.preview.v1";

function loadState(): State {
  const saved = sessionStorage.getItem(STORAGE_KEY);
  return saved ? (JSON.parse(saved) as State) : createState(seed, Date.now());
}

const state = loadState();
const save = () => sessionStorage.setItem(STORAGE_KEY, JSON.stringify(state));
const backend = createBackend(state, samples, { now: Date.now, save });

/** Puts the sample data back and reloads the app, keeping the doctor signed in. */
export function resetPreview() {
  const { sessions } = state;
  Object.assign(state, createState(seed, Date.now()));
  state.sessions = Object.fromEntries(
    Object.entries(sessions).filter(([, doctorId]) => state.doctors.some((d) => d.id === doctorId)),
  );
  save();
  window.location.assign(import.meta.env.BASE_URL);
}

const pause = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/** Roughly what the real round trip takes: longer for the calls that would wait on transcription or the AI filler. */
function latency(method: string, path: string) {
  if (method === "POST" && /\/sample-visits$/.test(path)) return 2500;
  if (method === "POST" && /\/reports$|\/regenerate$/.test(path)) return 1500;
  return 300 + Math.random() * 500;
}

async function toResponse(result: FakeResponse): Promise<Response> {
  if ("audio" in result) {
    const audio = await fetch(`${import.meta.env.BASE_URL}demo-audio/${result.audio}`);
    if (!audio.ok) throw new TypeError("Sample audio is unavailable");
    return new Response(await audio.blob(), { status: 200, headers: { "Content-Type": result.contentType } });
  }
  if (result.status === 204) return new Response(null, { status: 204 });
  const problem = result.status >= 400;
  return new Response(JSON.stringify(result.body), {
    status: result.status,
    headers: { "Content-Type": problem ? "application/problem+json" : "application/json" },
  });
}

async function exchange(url: string, method: string, headers: Headers, body: unknown) {
  const parsed = new URL(url, window.location.origin);
  const path = parsed.pathname.replace(/^\/api/, "");
  await pause(latency(method, path));
  const token = headers.get("Authorization")?.replace(/^Bearer /, "") ?? null;
  return toResponse(await backend.handle({ method, path, query: parsed.searchParams, token, body }));
}

/** Answers the API client from the in-browser backend instead of the network. */
export const previewTransport: Transport = {
  fetch: (url, init) => {
    const body = typeof init.body === "string" ? JSON.parse(init.body) : init.body;
    return exchange(url, init.method ?? "GET", new Headers(init.headers), body);
  },
  upload: (url, form, headers) => exchange(url, "POST", headers, form),
};
