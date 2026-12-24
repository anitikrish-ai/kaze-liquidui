import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { preloadGlassEngine } from "liquidui/react";
import { App } from "./App";
import "./styles.css";

// Preload WebGL2 Liquid Glass engine at startup (ROR_LIQ.md section 7 & 8)
preloadGlassEngine();

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <App />
  </StrictMode>
);
