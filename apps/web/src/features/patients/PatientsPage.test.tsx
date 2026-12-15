import { screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { filterPatients } from "@/test/fixtures";
import { json, mockFetch } from "@/test/http";
import { renderRoutes, signIn } from "@/test/render";
import { PatientsPage } from "./PatientsPage";

const routes = [
  { path: "/patients", element: <PatientsPage /> },
  { path: "/patients/:id", element: <p>Profile</p> },
];

afterEach(() => {
  vi.unstubAllGlobals();
});

function patientQueries(fetch: ReturnType<typeof mockFetch>) {
  return fetch.mock.calls
    .map(([input]) => new URL(String(input), "http://localhost"))
    .filter((url) => url.pathname === "/api/patients")
    .map((url) => url.searchParams.get("query"));
}

describe("PatientsPage", () => {
  it("lists patients with age, sex, last visit and open drafts", async () => {
    mockFetch({ ...signIn(), "GET /api/patients": (url) => json(filterPatients(url.searchParams.get("query"))) });
    renderRoutes(routes, "/patients");

    const maria = (await screen.findByRole("link", { name: "Maria Santos" })).closest("tr")!;
    expect(maria).toHaveTextContent("FM-482913");
    expect(maria).toHaveTextContent("Female");
    expect(screen.getByRole("link", { name: "Tom Okafor" }).closest("tr")).toHaveTextContent("No visits");
  });

  it("searches once the typing pauses", async () => {
    const fetch = mockFetch({
      ...signIn(),
      "GET /api/patients": (url) => json(filterPatients(url.searchParams.get("query"))),
    });
    const { user } = renderRoutes(routes, "/patients");
    await screen.findByRole("link", { name: "Tom Okafor" });

    await user.type(screen.getByRole("searchbox", { name: "Search patients" }), "mar");

    await waitFor(() => expect(screen.queryByRole("link", { name: "Tom Okafor" })).not.toBeInTheDocument());
    expect(screen.getByRole("link", { name: "Maria Santos" })).toBeInTheDocument();
    expect(patientQueries(fetch)).toEqual(["", "mar"]);
  });

  it("offers to clear a search that matches nobody", async () => {
    mockFetch({ ...signIn(), "GET /api/patients": (url) => json(filterPatients(url.searchParams.get("query"))) });
    const { user } = renderRoutes(routes, "/patients");
    await screen.findByRole("link", { name: "Tom Okafor" });

    await user.type(screen.getByRole("searchbox", { name: "Search patients" }), "zzz");
    await user.click(await screen.findByRole("button", { name: "Clear search" }));

    expect(await screen.findByRole("link", { name: "Tom Okafor" })).toBeInTheDocument();
  });

  it("invites adding the first patient when there are none", async () => {
    mockFetch({ ...signIn(), "GET /api/patients": () => json([]) });
    renderRoutes(routes, "/patients");

    expect(await screen.findByText(/No patients yet/)).toBeInTheDocument();
    expect(screen.getAllByRole("button", { name: "Add patient" })).toHaveLength(2);
  });
});
