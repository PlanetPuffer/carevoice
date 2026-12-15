import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { TRANSCRIPT } from "@/test/fixtures";
import { json, mockFetch } from "@/test/http";
import { renderRoutes, signIn } from "@/test/render";
import { TranscriptView } from "./TranscriptView";

function renderView(props: Partial<Parameters<typeof TranscriptView>[0]> = {}) {
  return renderRoutes([{ path: "/", element: <TranscriptView transcript={TRANSCRIPT} title="Recording 1" {...props} /> }]);
}

function speakers() {
  return within(screen.getByRole("list", { name: "Recording 1 transcript" }))
    .getAllByRole("button")
    .map((line) => line.textContent?.match(/^(Doctor|Patient)/)?.[0]);
}

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("TranscriptView", () => {
  it("labels each line with its speaker and time, keyed for linking", () => {
    mockFetch(signIn());
    renderView();

    expect(speakers()).toEqual(["Doctor", "Patient", "Doctor"]);
    const line = document.getElementById("u-12-1")!;
    expect(line).toHaveTextContent("Patient");
    expect(line).toHaveTextContent("0:04");
    expect(line).toHaveTextContent("This cough has been going on for about two weeks.");
  });

  it("swaps the speakers through the API", async () => {
    const swapped = {
      ...TRANSCRIPT,
      utterances: TRANSCRIPT.utterances.map((u) => ({ ...u, speaker: u.speaker === "DOCTOR" ? "PATIENT" : "DOCTOR" })),
    };
    const fetch = mockFetch({ ...signIn(), "POST /api/transcripts/12/swap-speakers": () => json(swapped) });
    const { user } = renderView();

    await user.click(screen.getByRole("button", { name: "Swap speakers" }));

    await waitFor(() =>
      expect(fetch.mock.calls.some(([url, init]) => String(url).endsWith("/swap-speakers") && init?.method === "POST")).toBe(true),
    );
  });

  it("moves between lines with the arrow keys", async () => {
    mockFetch(signIn());
    const { user } = renderView();

    const first = document.getElementById("u-12-0")!;
    first.focus();
    await user.keyboard("{ArrowDown}");
    expect(document.activeElement).toHaveAttribute("id", "u-12-1");
    await user.keyboard("{End}");
    expect(document.activeElement).toHaveAttribute("id", "u-12-2");
    await user.keyboard("{Home}");
    expect(document.activeElement).toHaveAttribute("id", "u-12-0");
    expect(first).toHaveAttribute("tabindex", "0");
    expect(document.getElementById("u-12-1")).toHaveAttribute("tabindex", "-1");
  });

  it("loads the audio with the bearer token when a line is played", async () => {
    vi.stubGlobal("URL", Object.assign(URL, { createObjectURL: vi.fn(() => "blob:audio"), revokeObjectURL: vi.fn() }));
    const fetch = mockFetch({
      ...signIn(),
      "GET /api/recordings/21/audio": () => new Response("ID3", { headers: { "Content-Type": "audio/mpeg" } }),
    });
    const { user } = renderView();

    await user.click(document.getElementById("u-12-2")!);

    await waitFor(() => expect(document.querySelector("audio")).toHaveAttribute("src", "blob:audio"));
    const audio = fetch.mock.calls.find(([url]) => String(url).endsWith("/recordings/21/audio"))!;
    expect(new Headers(audio[1]?.headers).get("Authorization")).toBe("Bearer test-token");
  });

  it("emphasises highlighted lines", () => {
    mockFetch(signIn());
    renderView({ highlighted: [{ transcriptId: 12, utteranceIndex: 2 }], searchTerm: "night" });

    expect(document.getElementById("u-12-2")!.className).toContain("ring-accent");
    expect(document.getElementById("u-12-0")!.className).not.toContain("ring-accent");
    expect(screen.getByText("night", { selector: "mark" })).toBeInTheDocument();
  });

  it("pauses the other recording when one starts playing", () => {
    mockFetch(signIn());
    const pause = vi.spyOn(HTMLMediaElement.prototype, "pause").mockImplementation(() => {});
    renderRoutes([
      {
        path: "/",
        element: (
          <>
            <TranscriptView transcript={TRANSCRIPT} title="Recording 1" />
            <TranscriptView transcript={{ ...TRANSCRIPT, id: 13, recordingId: 22 }} title="Recording 2" />
          </>
        ),
      },
    ]);
    const [first, second] = document.querySelectorAll("audio");

    fireEvent.play(first);
    expect(pause).not.toHaveBeenCalled();
    fireEvent.play(second);

    expect(pause.mock.contexts).toEqual([first]);
  });
});
