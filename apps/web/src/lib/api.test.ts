import { afterEach, describe, expect, it, vi } from "vitest";
import { json, mockFetch, problem } from "@/test/http";
import { api, ApiError, setUnauthorizedHandler, tokenStore } from "./api";

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("api", () => {
  it("prefixes /api, sends the bearer token and encodes JSON bodies", async () => {
    tokenStore.set("abc");
    const fetch = mockFetch({ "POST /api/patients": () => json({ id: 1 }, 201) });

    await expect(api("/patients", { method: "POST", json: { name: "Ada" } })).resolves.toEqual({ id: 1 });

    const [, init] = fetch.mock.calls[0];
    const headers = new Headers(init?.headers);
    expect(headers.get("Authorization")).toBe("Bearer abc");
    expect(headers.get("Content-Type")).toBe("application/json");
    expect(init?.body).toBe(JSON.stringify({ name: "Ada" }));
  });

  it("turns a problem detail into an ApiError", async () => {
    mockFetch({
      "POST /api/patients": () =>
        problem(409, "Conflict", "You already have a patient with this health number"),
    });

    const error = await api("/patients", { method: "POST", json: {} }).catch((e) => e);

    expect(error).toBeInstanceOf(ApiError);
    expect(error).toMatchObject({
      status: 409,
      title: "Conflict",
      detail: "You already have a patient with this health number",
    });
  });

  it("clears the token and signs out when an authenticated request gets a 401", async () => {
    tokenStore.set("expired");
    const onUnauthorized = vi.fn();
    setUnauthorizedHandler(onUnauthorized);
    mockFetch({ "GET /api/me": () => problem(401, "Unauthorized", "Token expired") });

    await expect(api("/me")).rejects.toMatchObject({ status: 401 });

    expect(tokenStore.get()).toBeNull();
    expect(onUnauthorized).toHaveBeenCalledOnce();
  });

  it("ignores a late 401 for a token that has since been replaced", async () => {
    tokenStore.set("old-token");
    const onUnauthorized = vi.fn();
    setUnauthorizedHandler(onUnauthorized);
    mockFetch({
      "GET /api/dashboard": () => {
        tokenStore.set("new-token");
        return problem(401, "Unauthorized", "Token expired");
      },
    });

    await expect(api("/dashboard")).rejects.toMatchObject({ status: 401 });

    expect(tokenStore.get()).toBe("new-token");
    expect(onUnauthorized).not.toHaveBeenCalled();
  });

  it("leaves a failed sign-in to the form", async () => {
    const onUnauthorized = vi.fn();
    setUnauthorizedHandler(onUnauthorized);
    mockFetch({ "POST /api/auth/login": () => problem(401, "Unauthorized", "Wrong email or password") });

    await expect(api("/auth/login", { method: "POST", json: {} })).rejects.toMatchObject({
      status: 401,
      detail: "Wrong email or password",
    });
    expect(onUnauthorized).not.toHaveBeenCalled();
  });

  it("reports an unreachable server as a network error", async () => {
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new TypeError("Failed to fetch")));

    await expect(api("/dashboard")).rejects.toMatchObject({ status: 0, title: "Network error" });
  });
});
