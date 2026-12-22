import { act, screen, waitFor } from "@testing-library/react";
import { Link } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { READY_RECORDING } from "@/test/fixtures";
import { json, mockFetch, problem } from "@/test/http";
import { FakeMediaRecorder, stopTrack, stream, stubMicrophone } from "@/test/media";
import { renderRoutes, signIn } from "@/test/render";
import { Recorder } from "./Recorder";

beforeEach(() => {
  vi.stubGlobal("MediaRecorder", FakeMediaRecorder);
  stubMicrophone(() => Promise.resolve(stream));
});

afterEach(() => {
  vi.unstubAllGlobals();
  stopTrack.mockClear();
});

function renderRecorder() {
  return renderRoutes([
    {
      path: "/",
      element: (
        <>
          <Recorder encounterId={8} />
          <Link to="/patients">Patients</Link>
          <Link to="/?tab=search">Same page</Link>
        </>
      ),
    },
    { path: "/patients", element: <p>Patients page</p> },
  ]);
}

function unloadIsBlocked() {
  const event = new Event("beforeunload", { cancelable: true });
  window.dispatchEvent(event);
  return event.defaultPrevented;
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

  it("keeps a recording that stopped early and uploads it only when asked", async () => {
    const fetch = mockFetch({
      ...signIn(),
      "POST /api/encounters/8/recordings": () => json({ ...READY_RECORDING, status: "PROCESSING" }, 202),
    });
    const { user } = renderRecorder();
    const uploads = () => fetch.mock.calls.filter(([, init]) => init?.method === "POST");

    await user.click(screen.getByRole("button", { name: "Start recording" }));
    await screen.findByRole("button", { name: "Stop" });
    await act(async () => FakeMediaRecorder.last!.fail());

    expect(screen.getByRole("alert")).toHaveTextContent(/stopped early.*0:00/);
    expect(uploads()).toHaveLength(0);
    expect(unloadIsBlocked()).toBe(true);
    await user.click(screen.getByRole("button", { name: "Upload & transcribe" }));

    await waitFor(() => expect(screen.getByRole("button", { name: "Start recording" })).toBeInTheDocument());
    expect(uploads()).toHaveLength(1);
  });

  it("explains a blocked microphone", async () => {
    stubMicrophone(() => Promise.reject(new DOMException("denied", "NotAllowedError")));
    mockFetch(signIn());
    const { user } = renderRecorder();

    await user.click(screen.getByRole("button", { name: "Start recording" }));

    expect(await screen.findByRole("alert")).toHaveTextContent(/Microphone access is blocked/);
  });

  it("asks before leaving the page during a recording, and discards it only when confirmed", async () => {
    mockFetch(signIn());
    const { user, router } = renderRecorder();
    expect(unloadIsBlocked()).toBe(false);

    await user.click(screen.getByRole("button", { name: "Start recording" }));
    await screen.findByRole("button", { name: "Stop" });
    expect(unloadIsBlocked()).toBe(true);

    await user.click(screen.getByRole("link", { name: "Patients" }));
    expect(await screen.findByRole("dialog", { name: "Discard this recording?" })).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Keep it" }));

    expect(router.state.location.pathname).toBe("/");
    expect(screen.getByRole("button", { name: "Stop" })).toBeInTheDocument();
    expect(stopTrack).not.toHaveBeenCalled();

    await user.click(screen.getByRole("link", { name: "Patients" }));
    await user.click(await screen.findByRole("button", { name: "Discard and leave" }));

    expect(await screen.findByText("Patients page")).toBeInTheDocument();
    expect(stopTrack).toHaveBeenCalled();
  });

  it("asks before leaving with a take that has not been uploaded", async () => {
    mockFetch(signIn());
    const { user, router } = renderRecorder();

    await user.click(screen.getByRole("button", { name: "Start recording" }));
    await user.click(await screen.findByRole("button", { name: "Stop" }));
    await screen.findByRole("button", { name: "Upload & transcribe" });

    await user.click(screen.getByRole("link", { name: "Same page" }));
    expect(router.state.location.search).toBe("?tab=search");
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();

    await user.click(screen.getByRole("link", { name: "Patients" }));
    expect(await screen.findByRole("dialog", { name: "Discard this recording?" })).toHaveTextContent("It has not been saved");
    await user.click(screen.getByRole("button", { name: "Keep it" }));
    expect(router.state.location.pathname).toBe("/");
    expect(screen.getByRole("button", { name: "Upload & transcribe" })).toBeInTheDocument();
  });
});
