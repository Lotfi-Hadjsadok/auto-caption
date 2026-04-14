import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";

export default defineConfig(({ command }) => ({
  // Dev server needs "/"; packaged Electron loadFile(file://) needs relative "./" assets.
  base: command === "build" ? "./" : "/",
  plugins: [react(), tailwindcss()],
}));
