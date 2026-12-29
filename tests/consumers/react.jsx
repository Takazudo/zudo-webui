import { createRoot } from "react-dom/client";
import { flushSync } from "react-dom";
import { createExternalPreviewRuntime } from "@takazudo/zudo-sg/preview/runtime";
import { Controls } from "./controls";

createExternalPreviewRuntime({
  fullReset: true,
  mount({ props }) {
    const root = createRoot(document.querySelector("main"));
    function update(next) {
      flushSync(() => root.render(<Controls {...next} />));
    }
    update(props);
    return { update, dispose: () => root.unmount() };
  },
});
