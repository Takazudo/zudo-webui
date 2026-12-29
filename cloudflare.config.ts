export default {
  worker: {
    name: "zudo-webui",
    compatibilityDate: "2026-12-17",
    // The release owner attaches the custom domain separately. See DEPLOY.md.
    workersDev: false,
    previewUrls: false,
    assets: {
      htmlHandling: "auto-trailing-slash",
      notFoundHandling: "404-page",
    },
  },
};
