import { screen } from "@testing-library/react";
import type { RouteObject } from "react-router-dom";
import { afterEach, describe, expect, it, vi } from "vitest";
import { json, mockFetch, problem } from "@/test/http";
import { DOCTOR, renderRoutes, signIn } from "@/test/render";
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

  it("keeps the session when the server fails while checking it", async () => {
    let meCalls = 0;
    mockFetch({
      ...signIn(),
      "GET /api/me": () =>
        ++meCalls === 1 ? problem(500, "Internal Server Error", "Something went wrong") : json(DOCTOR),
      "GET /api/dashboard": () => json(EMPTY_DASHBOARD),
    });
    const { user, router } = renderRoutes(routes, "/");

    expect(await screen.findByRole("heading", { name: "Could not reach CareVoice" })).toBeInTheDocument();
    expect(localStorage.getItem("carevoice.token")).toBe("test-token");
    expect(router.state.location.pathname).toBe("/");

    await user.click(screen.getByRole("button", { name: "Try again" }));

    expect(await screen.findByRole("navigation", { name: "Main" })).toBeInTheDocument();
    expect(meCalls).toBe(2);
  });

  it("signs out from the sidebar", async () => {
    mockFetch({ ...signIn(), "GET /api/dashboard": () => json(EMPTY_DASHBOARD) });
    const { user, router } = renderRoutes(routes, "/");

    await user.click(await screen.findByRole("button", { name: "Sign out" }));

    expect(await screen.findByRole("heading", { name: "Sign in" })).toBeInTheDocument();
    expect(router.state.location.pathname).toBe("/login");
    expect(localStorage.getItem("carevoice.token")).toBeNull();
  });

  it("gives every lazily loaded screen an error page, so a stale chunk can be reloaded", () => {
    const lazy: RouteObject[] = [];
    const walk = (list: RouteObject[]) =>
      list.forEach((route) => {
        if (route.lazy) lazy.push(route);
        if (route.children) walk(route.children);
      });
    walk(routes);

    expect(lazy.map((route) => route.path)).toEqual(["/reports/:id", "/templates"]);
    for (const route of lazy) expect(route.errorElement).toBeTruthy();
  });
});
