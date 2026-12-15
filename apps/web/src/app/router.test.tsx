import { screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { json, mockFetch, problem } from "@/test/http";
import { renderRoutes, signIn } from "@/test/render";
import { routes } from "./router";

const EMPTY_DASHBOARD = { patientCount: 0, draftCount: 0, signedThisWeek: 0, recentEncounters: [], drafts: [] };

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("routes", () => {
  it("sends a signed-out visitor to the sign-in page", async () => {
    mockFetch({});
    const { router } = renderRoutes(routes, "/patients");

    expect(await screen.findByRole("heading", { name: "Sign in" })).toBeInTheDocument();
    expect(router.state.location.pathname).toBe("/login");
  });

  it("shows the shell with the doctor once signed in", async () => {
    mockFetch({ ...signIn(), "GET /api/dashboard": () => json(EMPTY_DASHBOARD) });
    renderRoutes(routes, "/");

    expect(await screen.findByRole("navigation", { name: "Main" })).toBeInTheDocument();
    expect(screen.getByText("Dr. Avery Chen")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Patients" })).toHaveAttribute("href", "/patients");
  });

  it("drops an expired session back to sign-in", async () => {
    mockFetch({ ...signIn(), "GET /api/me": () => problem(401, "Unauthorized", "Token expired") });
    const { router } = renderRoutes(routes, "/");

    expect(await screen.findByRole("heading", { name: "Sign in" })).toBeInTheDocument();
    expect(router.state.location.pathname).toBe("/login");
  });

  it("signs out from the sidebar", async () => {
    mockFetch({ ...signIn(), "GET /api/dashboard": () => json(EMPTY_DASHBOARD) });
    const { user, router } = renderRoutes(routes, "/");

    await user.click(await screen.findByRole("button", { name: "Sign out" }));

    expect(await screen.findByRole("heading", { name: "Sign in" })).toBeInTheDocument();
    expect(router.state.location.pathname).toBe("/login");
    expect(localStorage.getItem("carevoice.token")).toBeNull();
  });
});
