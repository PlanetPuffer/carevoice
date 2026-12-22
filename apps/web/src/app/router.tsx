import { createBrowserRouter, type RouteObject } from "react-router-dom";
import { DashboardPage } from "@/features/dashboard/DashboardPage";
import { EncounterPage } from "@/features/encounters/EncounterPage";
import { LoginPage } from "@/features/auth/LoginPage";
import { RegisterPage } from "@/features/auth/RegisterPage";
import { PatientProfilePage } from "@/features/patients/PatientProfilePage";
import { PatientsPage } from "@/features/patients/PatientsPage";
import { AppShell } from "./AppShell";
import { NotFoundPage } from "./NotFoundPage";
import { RootLayout } from "./RootLayout";
import { RouteErrorPage } from "./RouteErrorPage";
import { GuestOnly, ProtectedRoute } from "./ProtectedRoute";

export const routes: RouteObject[] = [
  {
    element: <RootLayout />,
    children: [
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
              { path: "/", element: <DashboardPage /> },
              { path: "/patients", element: <PatientsPage /> },
              { path: "/patients/:id", element: <PatientProfilePage /> },
              { path: "/encounters/:id", element: <EncounterPage /> },
              // The editor and template screens are the heaviest, so they load on first visit.
              {
                path: "/reports/:id",
                handle: { wide: true },
                errorElement: <RouteErrorPage />,
                lazy: () => import("@/features/reports/ReportEditorPage").then((m) => ({ Component: m.ReportEditorPage })),
              },
              {
                path: "/templates",
                errorElement: <RouteErrorPage />,
                lazy: () => import("@/features/templates/TemplatesPage").then((m) => ({ Component: m.TemplatesPage })),
              },
              { path: "*", element: <NotFoundPage /> },
            ],
          },
        ],
      },
    ],
  },
];

export function createRouter() {
  // The app is served from a subpath on GitHub Pages; BASE_URL is "/" everywhere else.
  return createBrowserRouter(routes, { basename: import.meta.env.BASE_URL.replace(/\/$/, "") || "/" });
}
