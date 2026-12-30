import { defineConfig } from "@takazudo/zfb/config";

export default defineConfig({
  wind: {
    reset: "owned-v1",
    sources: { roots: ["pages", "src"] },
    utilities: { placement: "before-authored" },
  },
});
