import { screen, waitFor, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { MARIA } from "@/test/fixtures";
import { json, mockFetch, problem } from "@/test/http";
import { renderRoutes, signIn } from "@/test/render";
import { PatientProfilePage } from "./PatientProfilePage";

const routes = [
  { path: "/patients/:id", element: <PatientProfilePage /> },
  { path: "/encounters/:id", element: <p>Visit</p> },
];

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("PatientProfilePage", () => {
  it("shows the demographics and the visits newest first", async () => {
    mockFetch({ ...signIn(), "GET /api/patients/3": () => json(MARIA) });
    renderRoutes(routes, "/patients/3");

    expect(await screen.findByRole("heading", { name: "Maria Santos" })).toBeInTheDocument();
    expect(screen.getByText("Allergies: Penicillin")).toBeInTheDocument();
    const details = screen.getByRole("heading", { name: "Details" }).closest("div")!.parentElement!;
    expect(details).toHaveTextContent("FM-482913");
    expect(details).toHaveTextContent("Prefers morning appointments");

    const visits = within(screen.getByRole("list", { name: "Visits, newest first" })).getAllByRole("link");
    expect(visits.map((link) => link.getAttribute("href"))).toEqual(["/encounters/8", "/encounters/5"]);
    expect(visits[0]).toHaveTextContent("Cough and wheezing");
    expect(visits[0]).toHaveTextContent("1 draft to sign");
    expect(visits[0]).toHaveTextContent("1 signed");
    expect(visits[1]).toHaveTextContent("No report yet");
  });

  it("marks the searched term in transcript hits and links to the line", async () => {
    mockFetch({
      ...signIn(),
      "GET /api/patients/3": () => json(MARIA),
      "GET /api/patients/3/transcripts/search": (url) =>
        json(
          url.searchParams.get("q") === "wheez"
            ? [
                {
                  transcriptId: 12,
                  encounterId: 8,
                  encounterStartedAt: "2026-03-02T15:30:00Z",
                  utteranceIndex: 4,
                  speaker: "PATIENT",
                  snippet: "There's a wheezing sound when I breathe out.",
                },
              ]
            : [],
        ),
    });
    const { user, router } = renderRoutes(routes, "/patients/3");

    await user.click(await screen.findByRole("tab", { name: "Search transcripts" }));
    await user.type(screen.getByRole("searchbox", { name: "Search transcripts" }), "wheez");

    const hit = await screen.findByRole("link", { name: /breathe out/ });
    expect(within(hit).getByText("wheez", { selector: "mark" })).toBeInTheDocument();
    expect(router.state.location.search).toBe("?tab=search&q=wheez");

    await user.click(hit);

    expect(router.state.location.pathname).toBe("/encounters/8");
    expect(router.state.location.hash).toBe("#u-12-4");
  });

  it("saves edits to the patient", async () => {
    const fetch = mockFetch({
      ...signIn(),
      "GET /api/patients/3": () => json(MARIA),
      "PATCH /api/patients/3": (_url, init) => json({ ...MARIA, ...JSON.parse(String(init.body)) }),
    });
    const { user } = renderRoutes(routes, "/patients/3");

    await user.click(await screen.findByRole("button", { name: "Edit" }));
    const allergies = screen.getByLabelText(/Allergies/);
    expect(allergies).toHaveValue("Penicillin");
    await user.clear(allergies);
    await user.type(allergies, "Penicillin, latex");
    await user.click(screen.getByRole("button", { name: "Save changes" }));

    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    const patch = fetch.mock.calls.find(([, init]) => init?.method === "PATCH")!;
    expect(JSON.parse(String(patch[1]?.body))).toMatchObject({ allergies: "Penicillin, latex" });
  });

  it("keeps the profile on screen when a refresh fails", async () => {
    let gets = 0;
    mockFetch({
      ...signIn(),
      "GET /api/patients/3": () => (++gets === 1 ? json(MARIA) : problem(503, "Service Unavailable", "The server is busy")),
    });
    const { queryClient } = renderRoutes(routes, "/patients/3");
    expect(await screen.findByRole("heading", { name: /Maria Santos/ })).toBeInTheDocument();

    await queryClient.refetchQueries({ queryKey: ["patient", 3] });

    expect(await screen.findByText(/Couldn't refresh/)).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: /Maria Santos/ })).toBeInTheDocument();
    expect(screen.queryByText("Could not load this")).not.toBeInTheDocument();
  });

  it("treats another doctor's patient as missing", async () => {
    mockFetch({ ...signIn(), "GET /api/patients/99": () => problem(404, "Not Found", "Patient not found") });
    renderRoutes(routes, "/patients/99");

    expect(await screen.findByRole("heading", { name: "Nothing here" })).toBeInTheDocument();
  });
});
