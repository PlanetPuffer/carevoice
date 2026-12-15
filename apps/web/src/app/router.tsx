import { createBrowserRouter, type RouteObject } from "react-router-dom";
import { DashboardPage } from "@/features/dashboard/DashboardPage";
import { EncounterPage } from "@/features/encounters/EncounterPage";
import { LoginPage } from "@/features/auth/LoginPage";
import { RegisterPage } from "@/features/auth/RegisterPage";
import { PatientProfilePage } from "@/features/patients/PatientProfilePage";
import { PatientsPage } from "@/features/patients/PatientsPage";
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
          { path: "/", element: <DashboardPage /> },
          { path: "/patients", element: <PatientsPage /> },
          { path: "/patients/:id", element: <PatientProfilePage /> },
          { path: "/encounters/:id", element: <EncounterPage /> },
          // The report editor is the heaviest screen, so it loads on first visit.
          {
            path: "/reports/:id",
            handle: { wide: true },
            lazy: () => import("@/features/reports/ReportEditorPage").then((m) => ({ Component: m.ReportEditorPage })),
          },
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
