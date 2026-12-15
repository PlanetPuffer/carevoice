import "@fontsource-variable/inter";
import "@fontsource/fraunces/500.css";
import "@fontsource/fraunces/600.css";
import "./styles/index.css";
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { Logo } from "@/components/brand/Logo";

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <main className="grid min-h-screen place-items-center">
      <Logo size={48} />
    </main>
  </StrictMode>,
);
