import { createBrowserRouter, type RouteObject } from "react-router-dom";
import { LoginPage } from "@/features/auth/LoginPage";
import { RegisterPage } from "@/features/auth/RegisterPage";
import { AppShell } from "./AppShell";
import { NotFoundPage } from "./NotFoundPage";
import { PlaceholderPage } from "./PlaceholderPage";
import { GuestOnly, ProtectedRoute } from "./ProtectedRoute";

export const routes: RouteObject[] = [
  {
    element: <GuestOnly />,
    children: [
      { path: "/login", element: <LoginPage /> },
      { path: "/register", element: <RegisterPage /> },
    ],
  },
  {
    element: <ProtectedRoute />,
    children: [
      {
        element: <AppShell />,
        children: [
          { path: "/", element: <PlaceholderPage title="Dashboard" /> },
          { path: "/patients", element: <PlaceholderPage title="Patients" /> },
          { path: "/patients/:id", element: <PlaceholderPage title="Patient" /> },
          { path: "/encounters/:id", element: <PlaceholderPage title="Visit" /> },
          { path: "/reports/:id", element: <PlaceholderPage title="Report" /> },
          { path: "/templates", element: <PlaceholderPage title="Templates" /> },
          { path: "*", element: <NotFoundPage /> },
        ],
      },
    ],
  },
];

export function createRouter() {
  return createBrowserRouter(routes);
}
