import { screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { DRAFT_ENCOUNTER, ENCOUNTER, REPORT, SIGNED_REPORT } from "@/test/fixtures";
import { json, mockFetch, problem } from "@/test/http";
import { renderRoutes, signIn } from "@/test/render";
import type { AuditEvent, Report } from "@/lib/types";
import { ReportEditorPage } from "./ReportEditorPage";

const routes = [
  { path: "/reports/:id", element: <ReportEditorPage /> },
  { path: "/encounters/:id", element: <p>Visit page</p> },
];

function routesFor(report: () => Report, extra: Parameters<typeof mockFetch>[0] = {}) {
  return mockFetch({
    ...signIn(),
    "GET /api/reports/30": () => json(report()),
    "GET /api/encounters/8": () => json(report().status === "SIGNED" ? ENCOUNTER : DRAFT_ENCOUNTER),
    ...extra,
  });
}

function highlightedLines() {
  return [...document.querySelectorAll("[data-utterance]")].filter((l) => l.className.includes("ring-2")).map((l) => l.id);
}

const scrollTo = vi.fn();

beforeEach(() => {
  scrollTo.mockClear();
  HTMLElement.prototype.scrollTo = scrollTo;
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("ReportEditorPage", () => {
  it("lays out the sections, their status and the transcript", async () => {
    routesFor(() => REPORT);
    renderRoutes(routes, "/reports/30");

    expect(await screen.findByRole("heading", { level: 1, name: "SOAP" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Visit with Maria Santos" })).toHaveAttribute("href", "/encounters/8");
    const nav = screen.getByRole("navigation", { name: "Report sections" });
    expect(within(nav).getAllByRole("button").map((b) => b.textContent)).toEqual([
      "Subjective, from the visit",
      "Objective, not mentioned",
      "Assessment, from the visit, no source cited",
      "Plan, edited by you",
    ]);
    expect(await screen.findByRole("list", { name: "Recording 1 transcript" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Sign report" })).toBeInTheDocument();
  });

  it("highlights exactly the lines the selected section cites and scrolls the transcript to them", async () => {
    routesFor(() => REPORT);
    const { user } = renderRoutes(routes, "/reports/30");

    await screen.findByRole("list", { name: "Recording 1 transcript" });
    expect(highlightedLines()).toEqual(["u-12-1", "u-12-2"]);
    expect(screen.getByText("Subjective · 2 cited lines")).toBeInTheDocument();

    scrollTo.mockClear();
    await user.click(screen.getByText("Chest X-ray"));

    expect(highlightedLines()).toEqual(["u-12-0"]);
    expect(screen.getByText("Plan · 1 cited line")).toBeInTheDocument();
    expect(scrollTo).toHaveBeenCalled();
    expect(scrollTo.mock.contexts.at(-1)).toBe(
      screen.getByRole("region", { name: "Transcript evidence" }).querySelector(".overflow-y-auto"),
    );
  });

  it("steps through a section's sources from its citations", async () => {
    routesFor(() => REPORT);
    const { user } = renderRoutes(routes, "/reports/30");

    const second = await screen.findByRole("button", { name: /^Source 2 of 2: Doctor 0:10/ });
    await user.click(second);

    expect(second).toHaveAttribute("aria-pressed", "true");
    expect(document.getElementById("u-12-2")!.className).toContain("ring-primary");
    expect(screen.getByText("2 of 2")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Next source" }));
    expect(screen.getByText("1 of 2")).toBeInTheDocument();
  });

  it("marks the sections that cite a line picked in the transcript", async () => {
    vi.spyOn(HTMLMediaElement.prototype, "play").mockResolvedValue(undefined);
    URL.createObjectURL = vi.fn(() => "blob:audio");
    URL.revokeObjectURL = vi.fn();
    routesFor(() => REPORT, { "GET /api/recordings/21/audio": () => new Response(new Blob(["a"])) });
    const { user } = renderRoutes(routes, "/reports/30");

    await screen.findByRole("list", { name: "Recording 1 transcript" });
    await user.click(document.getElementById("u-12-0")!);

    expect(screen.getByText("Cited by Plan")).toBeInTheDocument();
    expect(within(screen.getByRole("article", { name: "Plan" })).getByText("Cites the selected line")).toBeInTheDocument();
    expect(within(screen.getByRole("article", { name: "Subjective" })).queryByText("Cites the selected line")).not.toBeInTheDocument();
  });

  it("shows a signed report read-only with who signed it, and still exports", async () => {
    routesFor(() => SIGNED_REPORT);
    renderRoutes(routes, "/reports/30");

    const banner = await screen.findByText(/Signed by/);
    expect(banner).toHaveTextContent(/^Signed by Dr\. Avery Chen on .+ — locked$/);
    expect(screen.queryByRole("button", { name: /^Edit/ })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /Regenerate/ })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Sign report" })).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Export" })).toBeInTheDocument();
  });

  it("freezes the transcript of a signed report, since the report quotes it", async () => {
    routesFor(() => SIGNED_REPORT);
    renderRoutes(routes, "/reports/30");

    await screen.findByRole("list", { name: "Recording 1 transcript" });
    expect(screen.queryByRole("button", { name: "Swap speakers" })).not.toBeInTheDocument();
  });

  it("keeps speaker swapping on a draft until a refused swap shows the visit was signed", async () => {
    let encounter = DRAFT_ENCOUNTER;
    routesFor(() => REPORT, {
      "GET /api/encounters/8": () => json(encounter),
      "POST /api/transcripts/12/swap-speakers": () => {
        encounter = ENCOUNTER;
        return problem(409, "Conflict", "This visit has a signed report; its transcripts can no longer change.");
      },
    });
    const { user } = renderRoutes(routes, "/reports/30");

    await user.click(await screen.findByRole("button", { name: "Swap speakers" }));

    expect(await screen.findByText("This visit has a signed report; its transcripts can no longer change.")).toBeInTheDocument();
    await waitFor(() => expect(screen.queryByRole("button", { name: "Swap speakers" })).not.toBeInTheDocument());
  });

  it("switches to the signed state when a change is refused because the report was signed elsewhere", async () => {
    let server: Report = REPORT;
    routesFor(() => server, {
      "PATCH /api/reports/30/fields/subjective": () => {
        server = SIGNED_REPORT;
        return problem(409, "Conflict", "This report is signed and can no longer be changed.");
      },
    });
    const { user } = renderRoutes(routes, "/reports/30");

    await user.click(await screen.findByRole("button", { name: "Edit Subjective" }));
    await user.type(screen.getByRole("textbox", { name: "Subjective" }), " More.");
    await user.click(screen.getByRole("button", { name: "Save" }));

    expect(await screen.findByText(/Signed by/)).toHaveTextContent("Signed by Dr. Avery Chen");
    expect(screen.getByText("This report was signed elsewhere, so your last change was not saved.")).toBeInTheDocument();
    expect(screen.queryByRole("textbox")).not.toBeInTheDocument();
  });

  it("asks before leaving with an unsaved edit", async () => {
    routesFor(() => REPORT);
    const { user, router } = renderRoutes(routes, "/reports/30");

    await user.click(await screen.findByRole("button", { name: "Edit Subjective" }));
    await user.type(screen.getByRole("textbox", { name: "Subjective" }), " More.");
    await user.click(screen.getByRole("link", { name: "Visit with Maria Santos" }));

    const dialog = await screen.findByRole("dialog", { name: "Leave without saving?" });
    expect(dialog).toHaveTextContent("Your changes to Subjective have not been saved.");
    await user.click(within(dialog).getByRole("button", { name: "Keep editing" }));
    expect(router.state.location.pathname).toBe("/reports/30");
    expect(screen.getByRole("textbox", { name: "Subjective" })).toHaveValue("Two weeks of cough, worse at night. More.");

    await user.click(screen.getByRole("link", { name: "Visit with Maria Santos" }));
    await user.click(await screen.findByRole("button", { name: "Discard and leave" }));
    expect(await screen.findByText("Visit page")).toBeInTheDocument();
  });

  it("does not ask when nothing has changed", async () => {
    routesFor(() => REPORT);
    const { user } = renderRoutes(routes, "/reports/30");

    await user.click(await screen.findByRole("button", { name: "Edit Subjective" }));
    await user.click(screen.getByRole("link", { name: "Visit with Maria Santos" }));

    expect(await screen.findByText("Visit page")).toBeInTheDocument();
  });

  it("holds off regenerating the whole report while a section is being edited", async () => {
    const fetch = routesFor(() => REPORT, { "POST /api/reports/30/regenerate": () => json(REPORT) });
    const { user } = renderRoutes(routes, "/reports/30");

    await user.click(await screen.findByRole("button", { name: "Edit Subjective" }));

    const regenerateAll = screen.getByRole("button", { name: "Regenerate all" });
    expect(regenerateAll).toHaveAttribute("aria-disabled", "true");
    expect(regenerateAll).toHaveAccessibleDescription("Save or cancel your edits to Subjective before regenerating.");
    await user.click(regenerateAll);
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(fetch.mock.calls.some(([url]) => String(url).endsWith("/regenerate"))).toBe(false);

    await user.click(screen.getByRole("button", { name: "Cancel" }));
    expect(screen.getByRole("button", { name: "Regenerate all" })).not.toHaveAttribute("aria-disabled");
  });

  it("offers to regenerate when a newer recording exists, confirming because of the edits", async () => {
    const regenerated: Report = { ...REPORT, hasNewerRecordings: false };
    let server: Report = { ...REPORT, hasNewerRecordings: true };
    const fetch = routesFor(() => server, {
      "POST /api/reports/30/regenerate": () => {
        server = regenerated;
        return json(regenerated);
      },
    });
    const { user } = renderRoutes(routes, "/reports/30");

    expect(await screen.findByText("New recording since this draft")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Regenerate" }));
    const dialog = screen.getByRole("dialog", { name: "Regenerate the whole report?" });
    expect(dialog).toHaveTextContent("your edits to 1 section are lost");
    await user.click(within(dialog).getByRole("button", { name: "Regenerate all" }));

    await waitFor(() => expect(screen.queryByText("New recording since this draft")).not.toBeInTheDocument());
    expect(fetch.mock.calls.some(([url, init]) => String(url).endsWith("/reports/30/regenerate") && init?.method === "POST")).toBe(true);
  });

  it("lists the history with the doctor and time, newest first", async () => {
    const events: AuditEvent[] = [
      { id: 1, action: "CREATED", fieldKey: null, detail: null, doctorName: "Dr. Avery Chen", at: "2026-03-02T16:00:00Z" },
      { id: 2, action: "FIELD_EDITED", fieldKey: "plan", detail: null, doctorName: "Dr. Avery Chen", at: "2026-03-02T16:05:00Z" },
      { id: 3, action: "FIELD_REGENERATED", fieldKey: "subjective", detail: null, doctorName: "Dr. Avery Chen", at: "2026-03-02T16:06:00Z" },
      { id: 4, action: "SIGNED", fieldKey: null, detail: null, doctorName: "Dr. Avery Chen", at: "2026-03-02T16:20:00Z" },
      { id: 5, action: "EXPORTED", fieldKey: null, detail: "pdf", doctorName: "Dr. Avery Chen", at: "2026-03-02T16:21:00Z" },
    ];
    routesFor(() => SIGNED_REPORT, { "GET /api/reports/30/audit": () => json(events) });
    const { user } = renderRoutes(routes, "/reports/30");

    await user.click(await screen.findByRole("button", { name: "History" }));

    const items = within(await screen.findByRole("list", { name: "Report history" })).getAllByRole("listitem");
    expect(items.map((i) => i.querySelector("p")!.textContent)).toEqual([
      "Exported as PDF",
      "Signed the report",
      "Regenerated Subjective",
      "Edited Plan",
      "Created the draft from the transcript",
    ]);
    expect(items[0]).toHaveTextContent("Dr. Avery Chen");
    expect(items[0].querySelector("time")).toHaveAttribute("datetime", "2026-03-02T16:21:00Z");
  });

  it("opens the transcript in a slide-over when there is no room for three panes", async () => {
    vi.stubGlobal("matchMedia", (query: string) => ({
      matches: false,
      media: query,
      addEventListener: () => {},
      removeEventListener: () => {},
    }));
    routesFor(() => REPORT);
    const { user } = renderRoutes(routes, "/reports/30");

    await user.click(await screen.findByRole("button", { name: /^Source 1 of 2/ }));

    const sheet = await screen.findByRole("dialog", { name: "Transcript evidence" });
    expect(within(sheet).getByRole("list", { name: "Recording 1 transcript" })).toBeInTheDocument();
    expect(highlightedLines()).toEqual(["u-12-1", "u-12-2"]);
  });

  it("shows not found for a report that is missing or belongs to someone else", async () => {
    mockFetch({ ...signIn(), "GET /api/reports/30": () => problem(404, "Not Found", "Report not found") });
    renderRoutes(routes, "/reports/30");

    expect(await screen.findByRole("heading", { name: "Nothing here" })).toBeInTheDocument();
  });
});
