import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { DEMO_DOCTORS, DEMO_PASSWORD } from "@/features/auth/demoDoctors";
import type { Dashboard } from "@/lib/types";

// The pages build, where the runtime picks session storage.
async function loadTransport() {
  vi.stubEnv("MODE", "pages");
  vi.resetModules();
  const { previewTransport } = await import("./transport");
  return async <T,>(url: string, init: RequestInit = {}) => {
    const response = previewTransport.fetch(url, init);
    await vi.runAllTimersAsync();
    const settled = await response;
    return { status: settled.status, body: (await settled.json()) as T };
  };
}

async function signIn(call: Awaited<ReturnType<typeof loadTransport>>) {
  const { body } = await call<{ token: string }>("/api/auth/login", {
    method: "POST",
    body: JSON.stringify({ email: DEMO_DOCTORS[0].email, password: DEMO_PASSWORD }),
  });
  return { Authorization: `Bearer ${body.token}` };
}

describe("preview transport", () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ["setTimeout"] });
    sessionStorage.clear();
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
    vi.unstubAllEnvs();
  });

  it("moves the sample data so the latest visit is recent", async () => {
    const call = await loadTransport();
    const headers = await signIn(call);
    const { body } = await call<Dashboard>("/api/dashboard", { headers });
    const latest = Date.parse(body.recentEncounters[0].startedAt);
    expect(Date.now() - latest).toBeGreaterThan(0);
    expect(Date.now() - latest).toBeLessThan(2 * 24 * 60 * 60 * 1000);
  });

  it("keeps changes for the tab in session storage and never writes to local storage", async () => {
    const writes = vi.spyOn(Storage.prototype, "setItem");
    const call = await loadTransport();
    const headers = await signIn(call);
    const created = await call("/api/patients", {
      method: "POST",
      headers,
      body: JSON.stringify({ name: "Sam Lee", dateOfBirth: "1990-05-01", sex: "OTHER", healthNumber: "PV-1" }),
    });
    expect(created.status).toBe(201);
    expect(writes.mock.contexts.length).toBeGreaterThan(0);
    expect(writes.mock.contexts.every((storage) => storage === sessionStorage)).toBe(true);

    // A reload starts from what the tab saved.
    const reloaded = await loadTransport();
    const { body } = await reloaded<{ name: string }[]>("/api/patients", { headers });
    expect(body.map((p) => p.name)).toContain("Sam Lee");
  });

  it("answers with the API's problem responses", async () => {
    const call = await loadTransport();
    const { status, body } = await call("/api/patients", { headers: { Authorization: "Bearer stale" } });
    expect(status).toBe(401);
    expect(body).toMatchObject({ status: 401, title: "Unauthorized", detail: "Authentication is required" });
  });
});
