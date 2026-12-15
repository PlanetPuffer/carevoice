import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { createMemoryRouter, RouterProvider, type RouteObject } from "react-router-dom";
import { tokenStore } from "@/lib/api";
import { AuthProvider } from "@/lib/auth";
import type { Doctor } from "@/lib/types";
import { json } from "./http";

export const DOCTOR: Doctor = {
  id: 1,
  name: "Dr. Avery Chen",
  email: "dr.a@carevoice.dev",
  specialty: "Family Medicine",
};

/** Stores a token so AuthProvider loads the doctor from a mocked GET /api/me. */
export function signIn() {
  tokenStore.set("test-token");
  return { "GET /api/me": () => json(DOCTOR) };
}

export function renderRoutes(routes: RouteObject[], path = "/") {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  const router = createMemoryRouter(routes, { initialEntries: [path] });
  const user = userEvent.setup();
  render(
    <QueryClientProvider client={queryClient}>
      <AuthProvider>
        <RouterProvider router={router} />
      </AuthProvider>
    </QueryClientProvider>,
  );
  return { router, user, queryClient };
}
