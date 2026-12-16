import { QueryClientProvider } from "@tanstack/react-query";
import { lazy, Suspense, useState } from "react";
import { RouterProvider } from "react-router-dom";
import { AuthProvider } from "@/lib/auth";
import { queryClient } from "@/lib/queryClient";
import { preview } from "@/lib/runtime";
import { createRouter } from "./router";

// Only the GitHub Pages build carries the preview, so other builds never download it.
const PreviewBanner = preview
  ? lazy(() => import("@/preview/PreviewBanner").then((m) => ({ default: m.PreviewBanner })))
  : null;

export function App() {
  const [router] = useState(createRouter);
  return (
    <QueryClientProvider client={queryClient}>
      {PreviewBanner && (
        <Suspense fallback={null}>
          <PreviewBanner />
        </Suspense>
      )}
      <AuthProvider>
        <RouterProvider router={router} />
      </AuthProvider>
    </QueryClientProvider>
  );
}
