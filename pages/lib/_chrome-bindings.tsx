import { defineChromeBindings } from "@takazudo/zudo-doc/chrome-bindings";
import { BodyEndIslands } from "./_body-end-islands";

export const chromeBindings = defineChromeBindings({
  BodyEndIslands,
  sidebarsConfig: {
    "getting-started": { items: [], scopeRoot: "configured" },
    development: { items: [], scopeRoot: "configured" },
    products: { items: [], scopeRoot: "configured" },
  },
});
