import type { TransitionBeforePreparationEvent } from "@takazudo/zfb-runtime";

// Only these two static, same-origin GETs opt in. All other requests retain zfb's loader.
export function prepareRecipe(event: TransitionBeforePreparationEvent) {
  if (
    event.formData ||
    event.to.origin !== location.origin ||
    !["/recipes/", "/recipes/release/"].includes(event.to.pathname)
  )
    return;
  event.loader = async () => {
    const { signal } = event;
    if (event.sourceElement?.hasAttribute("data-slow")) {
      await new Promise<void>((resolve) => {
        const timer = setTimeout(resolve, 1500);
        signal.addEventListener(
          "abort",
          () => {
            clearTimeout(timer);
            resolve();
          },
          { once: true },
        );
      });
    }
    if (signal.aborted) return;
    try {
      const response = await fetch(event.to, { signal, redirect: "error" });
      if (
        !response.ok ||
        !response.headers.get("content-type")?.includes("text/html")
      )
        throw Error();
      const doc = new DOMParser().parseFromString(
        await response.text(),
        "text/html",
      );
      if (
        !doc.querySelector('meta[name="zfb-view-transitions-enabled"]') ||
        !doc.querySelector("main")
      )
        throw Error();
      event.newDocument = doc;
    } catch {
      if (signal.aborted) return;
      // Commit a retry surface at the failed URL. Retry replaces this entry.
      const fallback = document.cloneNode(true) as Document;
      fallback.title = "記事を読み込めませんでした";
      const template =
        fallback.querySelector<HTMLTemplateElement>("#recipe-error")!;
      fallback
        .querySelector("main")!
        .replaceChildren(template.content.cloneNode(true));
      event.newDocument = fallback;
    }
  };
}
