import { screen, waitFor, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { REPORT, SIGNED_REPORT, TRANSCRIPT } from "@/test/fixtures";
import { json, mockFetch, problem } from "@/test/http";
import { renderRoutes, signIn } from "@/test/render";
import type { Report } from "@/lib/types";
import { FieldCard } from "./FieldCard";
import { useReport } from "./useReport";

function Harness({ fieldKey }: { fieldKey: string }) {
  const report = useReport(30).data;
  if (!report) return null;
  const field = report.fields.find((f) => f.key === fieldKey)!;
  return <FieldCard report={report} field={field} transcripts={[TRANSCRIPT]} />;
}

function renderField(fieldKey: string) {
  return renderRoutes([{ path: "/", element: <Harness fieldKey={fieldKey} /> }]);
}

function card(name: string) {
  return screen.getByRole("article", { name });
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("FieldCard", () => {
  it("shows the text with its sources as speaker and time", async () => {
    mockFetch({ ...signIn(), "GET /api/reports/30": () => json(REPORT) });
    renderField("subjective");

    expect(await screen.findByText("Two weeks of cough, worse at night.")).toBeInTheDocument();
    const sources = within(card("Subjective")).getAllByRole("button", { name: /^Source/ });
    expect(sources.map((s) => s.textContent)).toEqual(["Patient 0:04", "Doctor 0:10"]);
    expect(sources[0]).toHaveAccessibleName(/This cough has been going on/);
    expect(within(card("Subjective")).queryByText("Edited")).not.toBeInTheDocument();
  });

  it("saves an edit with PATCH and then shows it as edited", async () => {
    let server: Report = REPORT;
    const fetch = mockFetch({
      ...signIn(),
      "GET /api/reports/30": () => json(server),
      "PATCH /api/reports/30/fields/subjective": (_url, init) => {
        const { text } = JSON.parse(String(init.body)) as { text: string };
        server = { ...server, values: { ...server.values, subjective: { ...server.values.subjective, text, edited: true } } };
        return json(server);
      },
    });
    const { user } = renderField("subjective");

    await user.click(await screen.findByRole("button", { name: "Edit Subjective" }));
    const box = screen.getByRole("textbox", { name: "Subjective" });
    expect(box).toHaveFocus();
    await user.clear(box);
    await user.type(box, "Cough for two weeks.");
    await user.click(screen.getByRole("button", { name: "Save" }));

    expect(await screen.findByText("Cough for two weeks.")).toBeInTheDocument();
    expect(within(card("Subjective")).getByText("Edited")).toBeInTheDocument();
    expect(screen.queryByRole("textbox")).not.toBeInTheDocument();
    const patch = fetch.mock.calls.find(([, init]) => init?.method === "PATCH")!;
    expect(JSON.parse(String(patch[1]!.body))).toEqual({ text: "Cough for two weeks." });
  });

  it("keeps the typed text and shows the reason when a save fails", async () => {
    mockFetch({
      ...signIn(),
      "GET /api/reports/30": () => json(REPORT),
      "PATCH /api/reports/30/fields/subjective": () => problem(502, "Bad Gateway", "The AI provider is unavailable."),
    });
    const { user } = renderField("subjective");

    await user.click(await screen.findByRole("button", { name: "Edit Subjective" }));
    await user.type(screen.getByRole("textbox", { name: "Subjective" }), " More.");
    await user.click(screen.getByRole("button", { name: "Save" }));

    expect(await screen.findByRole("alert")).toHaveTextContent("The AI provider is unavailable.");
    expect(screen.getByRole("textbox", { name: "Subjective" })).toHaveValue("Two weeks of cough, worse at night. More.");
  });

  it("shows a field that was not discussed in muted italics", async () => {
    mockFetch({ ...signIn(), "GET /api/reports/30": () => json(REPORT) });
    renderField("objective");

    const note = await screen.findByText("Not mentioned in the visit");
    expect(note).toHaveClass("italic", "text-muted");
  });

  it("marks AI text that cites no transcript line", async () => {
    mockFetch({ ...signIn(), "GET /api/reports/30": () => json(REPORT) });
    renderField("assessment");

    expect(await screen.findByText("Likely post-viral cough.")).toBeInTheDocument();
    expect(within(card("Assessment")).getByText("No source cited")).toBeInTheDocument();
  });

  it("renders a list field as bullet points", async () => {
    mockFetch({ ...signIn(), "GET /api/reports/30": () => json(REPORT) });
    renderField("plan");

    const items = within(await screen.findByRole("list")).getAllByRole("listitem");
    expect(items.map((i) => i.textContent)).toEqual(["Chest X-ray", "Review in one week"]);
  });

  it("regenerates an unedited field straight away", async () => {
    const regenerated = {
      ...REPORT,
      values: { ...REPORT.values, subjective: { ...REPORT.values.subjective, text: "Persistent cough for two weeks." } },
    };
    let server: Report = REPORT;
    mockFetch({
      ...signIn(),
      "GET /api/reports/30": () => json(server),
      "POST /api/reports/30/fields/subjective/regenerate": () => {
        server = regenerated;
        return json(regenerated);
      },
    });
    const { user } = renderField("subjective");

    await user.click(await screen.findByRole("button", { name: "Regenerate Subjective" }));

    expect(await screen.findByText("Persistent cough for two weeks.")).toBeInTheDocument();
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });

  it("asks before regenerating a field the doctor edited", async () => {
    const fetch = mockFetch({
      ...signIn(),
      "GET /api/reports/30": () => json(REPORT),
      "POST /api/reports/30/fields/plan/regenerate": () => json(REPORT),
    });
    const { user } = renderField("plan");

    await user.click(await screen.findByRole("button", { name: "Regenerate Plan" }));
    const dialog = screen.getByRole("dialog", { name: "Replace your edits to Plan?" });
    expect(within(dialog).getByRole("button", { name: "Keep my edits" })).toHaveFocus();
    await user.click(within(dialog).getByRole("button", { name: "Keep my edits" }));
    expect(fetch.mock.calls.some(([url]) => String(url).endsWith("/regenerate"))).toBe(false);

    await user.click(screen.getByRole("button", { name: "Regenerate Plan" }));
    await user.click(screen.getByRole("button", { name: "Regenerate" }));
    await waitFor(() => expect(fetch.mock.calls.some(([url]) => String(url).endsWith("/plan/regenerate"))).toBe(true));
  });

  it("has no edit or regenerate controls once the report is signed", async () => {
    mockFetch({ ...signIn(), "GET /api/reports/30": () => json(SIGNED_REPORT) });
    renderField("subjective");

    expect(await screen.findByText("Two weeks of cough, worse at night.")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /Edit/ })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /Regenerate/ })).not.toBeInTheDocument();
  });
});
