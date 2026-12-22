import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import path from "node:path";
import { defineConfig, loadEnv } from "vite";

import { seoPlugin } from "./build/seoPlugin.ts";

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), "VITE_");
  return {
    plugins: [react(), tailwindcss(), seoPlugin({ siteUrl: env.VITE_SITE_URL })],
    resolve: {
      alias: {
        "@": path.resolve(import.meta.dirname, "./src"),
      },
    },
    server: {
      port: 5173,
    },
    test: {
      environment: "jsdom",
      globals: true,
      setupFiles: "./src/test-setup.ts",
      // Las pruebas E2E (Playwright) viven en e2e/ y corren con `npm run test:e2e`, no con vitest.
      include: ["src/**/*.test.{ts,tsx}"],
      coverage: {
        provider: "v8",
        include: ["src/**/*.{ts,tsx}"],
        exclude: ["src/**/*.test.{ts,tsx}", "src/test-support/**", "src/test-setup.ts", "src/entry-server.tsx", "src/main.tsx"],
        reporter: ["text-summary", "html"],
        reportsDirectory: "./coverage",
      },
    },
  };
});
