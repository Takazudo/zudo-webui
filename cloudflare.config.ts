export default {
  worker: {
    name: "zudo-webui",
    compatibilityDate: "2026-12-17",
    domains: ["zudo-webui.zudolab.dev"],
    workersDev: false,
    previewUrls: false,
    assets: {
      htmlHandling: "auto-trailing-slash",
      notFoundHandling: "404-page",
    },
  },
};
