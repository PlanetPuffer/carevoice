import { screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { Dashboard } from "@/lib/types";
import { PATIENTS } from "@/test/fixtures";
import { json, mockFetch } from "@/test/http";
import { renderRoutes, signIn } from "@/test/render";
import { DashboardPage } from "./DashboardPage";

const DASHBOARD: Dashboard = {
  patientCount: 4,
  draftCount: 2,
  signedThisWeek: 1,
  recentEncounters: [
    {
      id: 7,
      reason: "Cough and wheezing",
      startedAt: "2026-03-02T15:30:00Z",
      recordingCount: 1,
      reportCount: 1,
      signedReportCount: 0,
      patientId: 3,
      patientName: "Maria Santos",
    },
  ],
  drafts: [
    {
      id: 12,
      encounterId: 7,
      patientId: 3,
      patientName: "Maria Santos",
      templateName: "SOAP",
      status: "DRAFT",
      generatedAt: "2026-03-02T16:00:00Z",
      signedAt: null,
    },
  ],
};

const routes = [
  { path: "/", element: <DashboardPage /> },
  { path: "/encounters/:id", element: <p>Encounter page</p> },
];

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("DashboardPage", () => {
  it("greets the doctor and shows the counts, drafts and recent visits", async () => {
    mockFetch({ ...signIn(), "GET /api/dashboard": () => json(DASHBOARD) });
    renderRoutes(routes);

    expect(await screen.findByRole("heading", { level: 1 })).toHaveTextContent(/, Dr\. Chen$/);
    const summary = screen.getByRole("region", { name: "Summary" });
    expect(await within(summary).findByText("4")).toBeInTheDocument();
    expect(within(summary).getByText("2")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /Maria Santos\s*SOAP/ })).toHaveAttribute("href", "/reports/12");
    expect(screen.getByRole("link", { name: /Cough and wheezing/ })).toHaveAttribute("href", "/encounters/7");
  });

  it("shows empty states with a way to start", async () => {
    mockFetch({
      ...signIn(),
      "GET /api/dashboard": () =>
        json({ patientCount: 0, draftCount: 0, signedThisWeek: 0, recentEncounters: [], drafts: [] }),
    });
    renderRoutes(routes);

    expect(await screen.findByText(/all caught up/)).toBeInTheDocument();
    expect(screen.getByText(/No visits yet/)).toBeInTheDocument();
  });

  it("starts a visit for the chosen patient and opens it", async () => {
    const fetch = mockFetch({
      ...signIn(),
      "GET /api/dashboard": () => json(DASHBOARD),
      "GET /api/patients": () => json(PATIENTS),
      "POST /api/patients/4/encounters": () =>
        json({ id: 31, reason: "Knee pain", startedAt: "2026-03-03T09:00:00Z", recordingCount: 0, reportCount: 0, signedReportCount: 0 }, 201),
    });
    const { user, router } = renderRoutes(routes);

    await user.click(await screen.findByRole("button", { name: "New visit" }));
    const dialog = await screen.findByRole("dialog", { name: "New visit" });
    await user.click(await within(dialog).findByRole("radio", { name: /Tom Okafor/ }));
    await user.type(within(dialog).getByLabelText("Reason for visit"), "Knee pain");
    await user.click(within(dialog).getByRole("button", { name: "Start visit" }));

    expect(await screen.findByText("Encounter page")).toBeInTheDocument();
    expect(router.state.location.pathname).toBe("/encounters/31");
    const post = fetch.mock.calls.find(([, init]) => init?.method === "POST");
    expect(JSON.parse(String(post?.[1]?.body))).toEqual({ reason: "Knee pain" });
  });

  it("asks for a patient and a reason before starting", async () => {
    mockFetch({ ...signIn(), "GET /api/dashboard": () => json(DASHBOARD), "GET /api/patients": () => json(PATIENTS) });
    const { user } = renderRoutes(routes);

    await user.click(await screen.findByRole("button", { name: "New visit" }));
    const dialog = await screen.findByRole("dialog", { name: "New visit" });
    await user.click(within(dialog).getByRole("button", { name: "Start visit" }));

    expect(within(dialog).getByText("Choose a patient.")).toBeInTheDocument();
    expect(within(dialog).getByText("Enter the reason for the visit.")).toBeInTheDocument();
  });
});
