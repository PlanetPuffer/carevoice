import { screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { READY_RECORDING } from "@/test/fixtures";
import { json, mockFetch, problem } from "@/test/http";
import { FakeMediaRecorder, stream, stubMicrophone } from "@/test/media";
import { renderRoutes, signIn } from "@/test/render";
import { Recorder } from "./Recorder";

beforeEach(() => {
  vi.stubGlobal("MediaRecorder", FakeMediaRecorder);
  stubMicrophone(() => Promise.resolve(stream));
});

afterEach(() => {
  vi.unstubAllGlobals();
});

function renderRecorder() {
  return renderRoutes([{ path: "/", element: <Recorder encounterId={8} /> }]);
}

describe("Recorder", () => {
  it("records, then uploads the take as webm", async () => {
    const fetch = mockFetch({
      ...signIn(),
      "POST /api/encounters/8/recordings": () => json({ ...READY_RECORDING, status: "PROCESSING" }, 202),
    });
    const { user } = renderRecorder();

    await user.click(screen.getByRole("button", { name: "Start recording" }));
    expect(await screen.findByText("Recording", { selector: "span" })).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Pause" }));
    expect(screen.getByText("Paused")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Stop" }));
    await user.click(await screen.findByRole("button", { name: "Upload & transcribe" }));

    await waitFor(() => expect(screen.getByRole("button", { name: "Start recording" })).toBeInTheDocument());
    const post = fetch.mock.calls.find(([, init]) => init?.method === "POST")!;
    const file = (post[1]?.body as FormData).get("file") as File;
    expect(file.name).toMatch(/^visit-.+\.webm$/);
    expect(file.type).toBe("audio/webm");
  });

  it("keeps the take and shows the reason when the upload fails", async () => {
    mockFetch({
      ...signIn(),
      "POST /api/encounters/8/recordings": () => problem(422, "Unprocessable Entity", "The audio file is empty"),
    });
    const { user } = renderRecorder();

    await user.click(screen.getByRole("button", { name: "Start recording" }));
    await user.click(await screen.findByRole("button", { name: "Stop" }));
    await user.click(await screen.findByRole("button", { name: "Upload & transcribe" }));

    expect(await screen.findByRole("alert")).toHaveTextContent("The audio file is empty");
    expect(screen.getByRole("button", { name: "Try again" })).toBeInTheDocument();
  });

  it("asks before discarding a take", async () => {
    mockFetch(signIn());
    const { user } = renderRecorder();

    await user.click(screen.getByRole("button", { name: "Start recording" }));
    await user.click(await screen.findByRole("button", { name: "Stop" }));
    await user.click(await screen.findByRole("button", { name: "Discard" }));
    expect(screen.getByText(/Discard this recording\?/)).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Discard" }));

    expect(screen.getByRole("button", { name: "Start recording" })).toBeInTheDocument();
  });

  it("explains a blocked microphone", async () => {
    stubMicrophone(() => Promise.reject(new DOMException("denied", "NotAllowedError")));
    mockFetch(signIn());
    const { user } = renderRecorder();

    await user.click(screen.getByRole("button", { name: "Start recording" }));

    expect(await screen.findByRole("alert")).toHaveTextContent(/Microphone access is blocked/);
  });
});
