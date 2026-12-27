import { defineConfig } from "vitest/config";

export default defineConfig({
  // Vite 8 transforms JSX with OXC and ignores esbuild.jsxImportSource.
  oxc: {
    jsx: { runtime: "automatic", importSource: "@takazudo/zfb/zudo-react" },
  },
  test: {
    include: ["tests/**/*.test.ts", "ui/**/*.test.{ts,tsx}"],
    environment: "happy-dom",
    maxWorkers: 2,
  },
});
