import { screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { tokenStore } from "@/lib/api";
import { json, mockFetch, problem } from "@/test/http";
import { DOCTOR, renderRoutes } from "@/test/render";
import { LoginPage } from "./LoginPage";

const routes = [
  { path: "/login", element: <LoginPage /> },
  { path: "/", element: <p>Dashboard home</p> },
];

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("LoginPage", () => {
  it("signs in and goes to the dashboard", async () => {
    const fetch = mockFetch({ "POST /api/auth/login": () => json({ token: "jwt-1", doctor: DOCTOR }) });
    const { user, router } = renderRoutes(routes, "/login");

    await user.type(screen.getByLabelText("Email"), "dr.a@carevoice.dev");
    await user.type(screen.getByLabelText("Password"), "carevoice-demo");
    await user.click(screen.getByRole("button", { name: "Sign in" }));

    expect(await screen.findByText("Dashboard home")).toBeInTheDocument();
    expect(router.state.location.pathname).toBe("/");
    expect(tokenStore.get()).toBe("jwt-1");
    expect(JSON.parse(String(fetch.mock.calls[0][1]?.body))).toEqual({
      email: "dr.a@carevoice.dev",
      password: "carevoice-demo",
    });
  });

  it("shows the server's message when the credentials are wrong", async () => {
    mockFetch({ "POST /api/auth/login": () => problem(401, "Unauthorized", "Invalid email or password") });
    const { user } = renderRoutes(routes, "/login");

    await user.type(screen.getByLabelText("Email"), "dr.a@carevoice.dev");
    await user.type(screen.getByLabelText("Password"), "wrong-password");
    await user.click(screen.getByRole("button", { name: "Sign in" }));

    expect(await screen.findByRole("alert")).toHaveTextContent("Invalid email or password");
    expect(screen.queryByText("Dashboard home")).not.toBeInTheDocument();
    expect(tokenStore.get()).toBeNull();
  });

  it("fills the credentials from a demo doctor", async () => {
    mockFetch({});
    const { user } = renderRoutes(routes, "/login");

    expect(screen.getAllByRole("button", { name: /^Use Dr\./ })).toHaveLength(3);
    await user.click(screen.getByRole("button", { name: /Use Dr\. Bilal Rahman/ }));

    expect(screen.getByLabelText("Email")).toHaveValue("dr.b@carevoice.dev");
    expect(screen.getByLabelText("Password")).toHaveValue("carevoice-demo");
    expect(screen.getByRole("button", { name: "Sign in" })).toHaveFocus();
  });
});
