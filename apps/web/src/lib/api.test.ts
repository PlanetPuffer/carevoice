import { afterEach, describe, expect, it, vi } from "vitest";
import { json, mockFetch, problem } from "@/test/http";
import { api, apiBlob, ApiError, attachmentFilename, setUnauthorizedHandler, tokenStore, upload } from "./api";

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

  it("fetches binary resources with the bearer token", async () => {
    tokenStore.set("abc");
    const fetch = mockFetch({
      "GET /api/recordings/5/audio": () => new Response("RIFF", { headers: { "Content-Type": "audio/wav" } }),
    });

    const blob = await apiBlob("/recordings/5/audio");

    expect(await blob.text()).toBe("RIFF");
    const headers = new Headers(fetch.mock.calls[0][1]?.headers);
    expect(headers.get("Authorization")).toBe("Bearer abc");
    expect(headers.get("Accept")).toBe("*/*");
  });

  it("uploads multipart data with the bearer token and reports progress", async () => {
    tokenStore.set("abc");
    const fetch = mockFetch({ "POST /api/encounters/7/recordings": () => json({ id: 1, status: "PROCESSING" }, 202) });
    const form = new FormData();
    form.append("file", new Blob(["x"], { type: "audio/webm" }), "visit.webm");
    const progress: number[] = [];

    await expect(
      upload("/encounters/7/recordings", form, { onProgress: (f) => progress.push(f) }),
    ).resolves.toEqual({ id: 1, status: "PROCESSING" });

    expect(progress).toEqual([0.5, 1]);
    const [, init] = fetch.mock.calls[0];
    expect(new Headers(init?.headers).get("Authorization")).toBe("Bearer abc");
    expect(init?.body).toBe(form);
  });

  it("turns a rejected upload into an ApiError", async () => {
    mockFetch({
      "POST /api/encounters/7/recordings": () =>
        problem(415, "Unsupported Media Type", "Unsupported audio type; use webm, ogg, mp3, wav, mp4 or m4a"),
    });

    await expect(upload("/encounters/7/recordings", new FormData())).rejects.toMatchObject({
      status: 415,
      detail: "Unsupported audio type; use webm, ogg, mp3, wav, mp4 or m4a",
    });
  });
});

describe("attachmentFilename", () => {
  it("reads quoted, bare and RFC 5987 encoded names", () => {
    expect(attachmentFilename('attachment; filename="report.pdf"')).toBe("report.pdf");
    expect(attachmentFilename("attachment; filename=report.docx")).toBe("report.docx");
    expect(attachmentFilename("attachment; filename=\"a.pdf\"; filename*=UTF-8''r%C3%A9sum%C3%A9.pdf")).toBe("résumé.pdf");
    expect(attachmentFilename("inline")).toBeNull();
    expect(attachmentFilename(null)).toBeNull();
  });
});
