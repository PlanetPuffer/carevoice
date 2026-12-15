import { act, fireEvent, screen, waitFor, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { DRAFT_ENCOUNTER, ENCOUNTER, READY_RECORDING, TEMPLATES, TRANSCRIPT } from "@/test/fixtures";
import { json, mockFetch, problem } from "@/test/http";
import { renderRoutes, signIn } from "@/test/render";
import type { EncounterDetail } from "@/lib/types";
import { EncounterPage } from "./EncounterPage";

const routes = [
  { path: "/encounters/:id", element: <EncounterPage /> },
  { path: "/reports/:id", element: <p>Report page</p> },
];

const PROCESSING: EncounterDetail = {
  ...ENCOUNTER,
  recordings: [{ ...READY_RECORDING, status: "PROCESSING", durationSec: null, transcriptId: null }],
  transcripts: [],
  reports: [],
};

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

function fileInput() {
  return document.querySelector<HTMLInputElement>('input[type="file"]')!;
}

describe("EncounterPage", () => {
  it("shows the transcript, recordings and reports of the visit", async () => {
    mockFetch({ ...signIn(), "GET /api/encounters/8": () => json(ENCOUNTER), "GET /api/templates": () => json(TEMPLATES) });
    renderRoutes(routes, "/encounters/8");

    expect(await screen.findByRole("heading", { name: "Cough and wheezing" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Maria Santos" })).toHaveAttribute("href", "/patients/3");
    expect(screen.getByRole("list", { name: "Recording 1 transcript" })).toHaveTextContent("What brings you in today?");
    expect(within(screen.getByRole("list", { name: "Recordings" })).getByText("Transcribed")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /SOAP/ })).toHaveAttribute("href", "/reports/30");
    expect(screen.getByRole("link", { name: /SOAP/ })).toHaveTextContent("Signed");
  });

  it("polls every 2 seconds while a recording is transcribing and stops once none are", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    let calls = 0;
    mockFetch({
      ...signIn(),
      "GET /api/encounters/8": () => json(++calls < 3 ? PROCESSING : ENCOUNTER),
      "GET /api/templates": () => json(TEMPLATES),
    });
    renderRoutes(routes, "/encounters/8");

    expect(await screen.findByText("You can leave this page and come back.", { exact: false })).toBeInTheDocument();
    expect(calls).toBe(1);

    await act(() => vi.advanceTimersByTimeAsync(2000));
    expect(calls).toBe(2);
    await act(() => vi.advanceTimersByTimeAsync(2000));
    expect(calls).toBe(3);
    expect(await screen.findByText("What brings you in today?")).toBeInTheDocument();

    await act(() => vi.advanceTimersByTimeAsync(10_000));
    expect(calls).toBe(3);
  });

  it("shows why a transcription failed and retries it", async () => {
    let server: EncounterDetail = {
      ...PROCESSING,
      recordings: [{ ...PROCESSING.recordings[0], status: "FAILED", error: "Interrupted; retry" }],
    };
    const fetch = mockFetch({
      ...signIn(),
      "GET /api/encounters/8": () => json(server),
      "GET /api/templates": () => json(TEMPLATES),
      "POST /api/recordings/21/retry": () => {
        server = PROCESSING;
        return json(PROCESSING.recordings[0], 202);
      },
    });
    const { user } = renderRoutes(routes, "/encounters/8");

    const recordings = await screen.findByRole("list", { name: "Recordings" });
    expect(within(recordings).getByText("Interrupted; retry")).toBeInTheDocument();

    await user.click(within(recordings).getByRole("button", { name: "Retry Recording 1" }));

    expect(await within(recordings).findByText("Transcribing…")).toBeInTheDocument();
    expect(within(recordings).queryByRole("button", { name: /Retry/ })).not.toBeInTheDocument();
    expect(fetch.mock.calls.some(([url, init]) => String(url).endsWith("/recordings/21/retry") && init?.method === "POST")).toBe(true);
  });

  it("swaps the speaker labels and refreshes transcript search", async () => {
    let server = DRAFT_ENCOUNTER;
    mockFetch({
      ...signIn(),
      "GET /api/encounters/8": () => json(server),
      "GET /api/templates": () => json(TEMPLATES),
      "POST /api/transcripts/12/swap-speakers": () => {
        const swapped = {
          ...TRANSCRIPT,
          utterances: TRANSCRIPT.utterances.map((u) => ({
            ...u,
            speaker: u.speaker === "DOCTOR" ? ("PATIENT" as const) : ("DOCTOR" as const),
          })),
        };
        server = { ...DRAFT_ENCOUNTER, transcripts: [swapped] };
        return json(swapped);
      },
    });
    const { user, queryClient } = renderRoutes(routes, "/encounters/8");
    queryClient.setQueryData(["transcript-search", 3, "cough"], []);

    await user.click(await screen.findByRole("button", { name: "Swap speakers" }));

    await waitFor(() => expect(document.getElementById("u-12-0")).toHaveTextContent(/^Patient/));
    expect(document.getElementById("u-12-1")).toHaveTextContent(/^Doctor/);
    expect(queryClient.getQueryState(["transcript-search", 3, "cough"])?.isInvalidated).toBe(true);
  });

  it("does not offer to swap speakers once a report of the visit is signed", async () => {
    mockFetch({ ...signIn(), "GET /api/encounters/8": () => json(ENCOUNTER), "GET /api/templates": () => json(TEMPLATES) });
    renderRoutes(routes, "/encounters/8");

    expect(await screen.findByRole("list", { name: "Recording 1 transcript" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Swap speakers" })).not.toBeInTheDocument();
  });

  it("explains a refused swap and refreshes the visit", async () => {
    let server = DRAFT_ENCOUNTER;
    mockFetch({
      ...signIn(),
      "GET /api/encounters/8": () => json(server),
      "GET /api/templates": () => json(TEMPLATES),
      "POST /api/transcripts/12/swap-speakers": () => {
        server = ENCOUNTER;
        return problem(409, "Conflict", "This visit has a signed report; its transcripts can no longer change.");
      },
    });
    const { user } = renderRoutes(routes, "/encounters/8");

    await user.click(await screen.findByRole("button", { name: "Swap speakers" }));

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "This visit has a signed report; its transcripts can no longer change.",
    );
    await waitFor(() => expect(screen.queryByRole("button", { name: "Swap speakers" })).not.toBeInTheDocument());
    expect(screen.getByRole("link", { name: /SOAP/ })).toHaveTextContent("Signed");
  });

  it("brings a linked transcript line into focus", async () => {
    mockFetch({ ...signIn(), "GET /api/encounters/8": () => json(ENCOUNTER), "GET /api/templates": () => json(TEMPLATES) });
    renderRoutes(routes, "/encounters/8#u-12-1");

    await waitFor(() => expect(document.activeElement).toHaveAttribute("id", "u-12-1"));
    expect(document.activeElement).toHaveTextContent("This cough has been going on");
  });

  it("marks and steps through matches when finding in the transcript", async () => {
    mockFetch({ ...signIn(), "GET /api/encounters/8": () => json(ENCOUNTER), "GET /api/templates": () => json(TEMPLATES) });
    const { user } = renderRoutes(routes, "/encounters/8");

    await user.type(await screen.findByRole("searchbox", { name: "Find in transcript" }), "cough");

    expect(screen.getByText("1 of 2")).toBeInTheDocument();
    expect(screen.getAllByText("cough", { selector: "mark" })).toHaveLength(2);
    await user.keyboard("{Enter}");
    expect(screen.getByText("2 of 2")).toBeInTheDocument();
  });

  it("uploads an audio file and keeps it even when an older poll answers afterwards", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    const uploaded = { ...PROCESSING.recordings[0], id: 22 };
    const withUpload = { ...PROCESSING, recordings: [...PROCESSING.recordings, uploaded] };
    let releaseStalePoll: () => void = () => {};
    let gets = 0;
    const fetch = mockFetch({
      ...signIn(),
      "GET /api/encounters/8": () => {
        gets += 1;
        if (gets === 1) return json(PROCESSING);
        if (gets === 2) return new Promise<Response>((resolve) => (releaseStalePoll = () => resolve(json(PROCESSING))));
        return json(withUpload);
      },
      "GET /api/templates": () => json(TEMPLATES),
      "POST /api/encounters/8/recordings": () => json(uploaded, 202),
    });
    renderRoutes(routes, "/encounters/8");
    await screen.findByRole("list", { name: "Recordings" });
    await act(() => vi.advanceTimersByTimeAsync(2000));
    expect(gets).toBe(2);

    const file = new File(["RIFF"], "visit.wav", { type: "audio/wav" });
    fireEvent.change(fileInput(), { target: { files: [file] } });

    const recordings = screen.getByRole("list", { name: "Recordings" });
    expect(await within(recordings).findByText("Recording 2")).toBeInTheDocument();
    await act(async () => {
      releaseStalePoll();
      await vi.advanceTimersByTimeAsync(100);
    });
    expect(within(recordings).getByText("Recording 2")).toBeInTheDocument();
    expect(within(recordings).getAllByText("Transcribing…")).toHaveLength(2);
    const body = fetch.mock.calls.find(([, init]) => init?.method === "POST")![1]!.body as FormData;
    expect((body.get("file") as File).name).toBe("visit.wav");
  });

  it("sends a file with no type as the type its extension implies", async () => {
    let server = ENCOUNTER;
    const fetch = mockFetch({
      ...signIn(),
      "GET /api/encounters/8": () => json(server),
      "GET /api/templates": () => json(TEMPLATES),
      "POST /api/encounters/8/recordings": () => {
        server = { ...ENCOUNTER, recordings: [...ENCOUNTER.recordings, { ...PROCESSING.recordings[0], id: 22 }] };
        return json(server.recordings[1], 202);
      },
    });
    renderRoutes(routes, "/encounters/8");
    await screen.findByRole("list", { name: "Recordings" });

    fireEvent.change(fileInput(), { target: { files: [new File(["ftyp"], "visit.m4a", { type: "" })] } });

    expect(await screen.findByText("Recording 2")).toBeInTheDocument();
    const body = fetch.mock.calls.find(([, init]) => init?.method === "POST")![1]!.body as FormData;
    expect((body.get("file") as File).type).toBe("audio/mp4");
  });

  it("keeps the page and the recorder when a background refresh fails", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    let gets = 0;
    mockFetch({
      ...signIn(),
      "GET /api/encounters/8": () =>
        ++gets === 1 ? json(PROCESSING) : problem(503, "Service Unavailable", "The server is busy"),
      "GET /api/templates": () => json(TEMPLATES),
    });
    renderRoutes(routes, "/encounters/8");
    expect(await screen.findByRole("heading", { name: "Cough and wheezing" })).toBeInTheDocument();
    const startButton = screen.getByRole("button", { name: "Start recording" });

    await act(() => vi.advanceTimersByTimeAsync(2000));

    expect(await screen.findByText(/Couldn't refresh/)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Start recording" })).toBe(startButton);
    expect(screen.getByRole("heading", { name: "Cough and wheezing" })).toBeInTheDocument();
    expect(screen.queryByText("Could not load this")).not.toBeInTheDocument();
  });

  it("rejects an unsupported file before uploading", async () => {
    const fetch = mockFetch({ ...signIn(), "GET /api/encounters/8": () => json(ENCOUNTER), "GET /api/templates": () => json(TEMPLATES) });
    renderRoutes(routes, "/encounters/8");
    await screen.findByRole("list", { name: "Recordings" });

    fireEvent.change(fileInput(), { target: { files: [new File(["x"], "notes.pdf", { type: "application/pdf" })] } });

    expect(await screen.findByRole("alert")).toHaveTextContent("notes.pdf is not a supported audio file");
    expect(fetch.mock.calls.some(([, init]) => init?.method === "POST")).toBe(false);
  });

  it("shows the API's reason when it refuses an upload", async () => {
    mockFetch({
      ...signIn(),
      "GET /api/encounters/8": () => json(ENCOUNTER),
      "GET /api/templates": () => json(TEMPLATES),
      "POST /api/encounters/8/recordings": () => problem(413, "Payload Too Large", "The audio file is larger than 100 MB"),
    });
    renderRoutes(routes, "/encounters/8");
    await screen.findByRole("list", { name: "Recordings" });

    fireEvent.change(fileInput(), { target: { files: [new File(["x"], "long.mp3", { type: "audio/mpeg" })] } });

    expect(await screen.findByRole("alert")).toHaveTextContent("The audio file is larger than 100 MB");
  });

  it("generates a report from the chosen template and opens it", async () => {
    const fetch = mockFetch({
      ...signIn(),
      "GET /api/encounters/8": () => json(ENCOUNTER),
      "GET /api/templates": () => json(TEMPLATES),
      "POST /api/encounters/8/reports": () => json({ id: 31 }, 201),
    });
    const { user, router } = renderRoutes(routes, "/encounters/8");

    const templates = await screen.findByRole("radiogroup", { name: "Template" });
    expect(within(templates).getByText("Yours")).toBeInTheDocument();
    await user.click(within(templates).getByText("SOAP"));
    await user.click(screen.getByRole("button", { name: "Generate report" }));

    await waitFor(() => expect(router.state.location.pathname).toBe("/reports/31"));
    const post = fetch.mock.calls.find(([url]) => String(url).endsWith("/encounters/8/reports"))!;
    expect(JSON.parse(String(post[1]?.body))).toEqual({ templateId: 2 });
  });

  it("asks for audio before a report can be generated", async () => {
    mockFetch({
      ...signIn(),
      "GET /api/encounters/8": () => json({ ...ENCOUNTER, recordings: [], transcripts: [], reports: [] }),
      "GET /api/templates": () => json(TEMPLATES),
    });
    renderRoutes(routes, "/encounters/8");

    expect(await screen.findByText(/No transcript yet/)).toBeInTheDocument();
    await screen.findByRole("radiogroup", { name: "Template" });
    expect(screen.getByRole("button", { name: "Generate report" })).toBeDisabled();
    expect(screen.getByText(/Record or upload audio first/)).toBeInTheDocument();
  });
});
