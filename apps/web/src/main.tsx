import "@fontsource-variable/inter";
import "@fontsource/fraunces/500.css";
import "@fontsource/fraunces/600.css";
import "./styles/index.css";
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { App } from "./app/App";

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
