import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

async function loadTokenStore(mode: string) {
  vi.stubEnv("MODE", mode);
  vi.resetModules();
  return (await import("./api")).tokenStore;
}

describe("runtime storage", () => {
  beforeEach(() => {
    localStorage.clear();
    sessionStorage.clear();
  });
  afterEach(() => vi.unstubAllEnvs());

  it("keeps the preview's sign-in for the tab only", async () => {
    const tokenStore = await loadTokenStore("pages");
    tokenStore.set("preview.token");
    expect(sessionStorage.getItem("carevoice.token")).toBe("preview.token");
    expect(localStorage.length).toBe(0);
  });

  it("keeps the full app's sign-in across tabs", async () => {
    const tokenStore = await loadTokenStore("production");
    tokenStore.set("jwt");
    expect(localStorage.getItem("carevoice.token")).toBe("jwt");
    expect(sessionStorage.length).toBe(0);
  });
});
