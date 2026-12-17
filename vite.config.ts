import { tanstackRouter } from "@tanstack/router-plugin/vite";
import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { fileURLToPath } from "node:url";
import { defineConfig } from "vite";
import { kitThemePlugin } from "./scripts/kit-theme-plugin.ts";

const kitDir = fileURLToPath(new URL("./ui-kit", import.meta.url));

export default defineConfig({
  // the path the site is served under: "/" by default, the repository's name on GitHub Pages
  // (npm run build:pages sets it)
  base: process.env.VITE_BASE || "/",
  plugins: [
    tanstackRouter({ target: "react", autoCodeSplitting: true }),
    react(),
    tailwindcss(),
    kitThemePlugin(kitDir),
  ],
  resolve: {
    alias: {
      "@": fileURLToPath(new URL("./src", import.meta.url)),
      "@kit": fileURLToPath(new URL("./ui-kit/src", import.meta.url)),
    },
    // the kit lives in ui-kit/ with its own node_modules; react and
    // the primitives must resolve to this project's copies, once
    dedupe: ["react", "react-dom", "radix-ui", "cn", "class-variance-authority"],
  },
  build: { chunkSizeWarningLimit: 700 },
  test: {
    environment: "jsdom",
    include: ["src/**/*.test.ts", "src/**/*.test.tsx"],
    setupFiles: ["./src/test/setup.ts"],
    // a page test renders whole pages in one test, which takes longer than the
    // default five seconds on a shared runner
    testTimeout: 30000,
  },
  // dev server port of this app; the browser scripts use 1273. when something else holds it,
  // vite takes the next free port and prints the address it chose
  server: { port: 1273, strictPort: false, fs: { allow: ["."] } },
});
