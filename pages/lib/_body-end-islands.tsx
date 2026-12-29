// Host-side body-end islands helper.
//
// Mirrors the sibling zudo-doc showcase's pages/lib/_body-end-islands.tsx,
// minus the doc-site islands this starter has no use for (AI chat, mermaid,
// doc-history, client-router bootstrap): this starter mounts only the
// engine's preview zdtp token panel bootstrap (`toggle-preview-token-panel`),
// which the header trigger `withZudoSg` injects opens on engine routes.
//
// pages/index.tsx imports this file directly (as well as reaching it through
// `_chrome-bindings.tsx`'s `chromeBindingsModule` wiring), so zfb's island
// scanner is guaranteed to walk page -> this helper -> the real
// engine-route bootstrap wrapper and register its constructor under the
// SSR marker name. `chromeBindingsModule` then makes the injected
// /components/* and /tokens routes render the same marker, so they hydrate
// against that registered constructor too — not just this starter's
// host-owned `/`.

import type { Description } from "@takazudo/zfb/zudo-react";
import SiteMotion from "./_site-motion";
import { Island } from "@takazudo/zfb";
import EngineRoutePreviewTokenPanelBootstrap from "./_engine-route-preview-token-panel-bootstrap";
import { previewTokenPanelCaptureScript } from "@takazudo/zudo-sg/token-tweak";

// The router records absolute scroll offsets for reload. Reflow can move a
// chapter heading without a scroll event, leaving that offset on the wrong
// paragraph. Follow only a fragment the reader is still positioned at.
function keepChapterAnchor() {
  const selector = "article.zd-content :is(h1,h2,h3,h4,h5,h6)";
  let pinned: Element | undefined;
  let position: number | undefined;
  function stillPinned() {
    if (position === undefined) return false;
    if (position === scrollY) return true;
    // A shorter chapter can force the viewport up to its new scroll limit
    // before ResizeObserver runs. Only that clamp counts as the same position.
    const root = document.documentElement;
    const limit = root.scrollHeight - root.clientHeight;
    return position > limit && Math.abs(scrollY - limit) <= 1;
  }
  const observer = new ResizeObserver(() => {
    const heading = pinned;
    if (!heading?.isConnected || !heading.matches(":target") || !stillPinned())
      return;
    if (
      document.activeElement !== document.body &&
      !heading.contains(document.activeElement)
    )
      return;
    // The sidebar transition changes line wrapping over several frames.
    // Follow the heading's actual width, including the last frame.
    if (Math.abs(offset(heading)) > 1) {
      heading.scrollIntoView({ behavior: "instant" });
      position = scrollY;
    }
  });
  function offset(heading: Element) {
    return (
      heading.getBoundingClientRect().top -
      parseFloat(getComputedStyle(heading).scrollMarginTop)
    );
  }
  function release() {
    observer.disconnect();
    pinned = undefined;
    position = undefined;
    document.documentElement.removeAttribute("data-zui-chapter-pinned");
  }
  // Release at the time the reader scrolls. A later resize may clamp the
  // new reading position to the very same page bottom.
  document.addEventListener("scroll", () => {
    if (position !== undefined && !stillPinned()) release();
  });
  document.addEventListener("focusin", () => {
    if (
      position !== undefined &&
      !document.querySelector(":target")?.contains(document.activeElement)
    )
      release();
  });
  function remember(explicit = false) {
    const heading =
      location.hash && location.pathname.startsWith("/docs/")
        ? document.querySelector(selector + ":target")
        : null;
    // A late hashchange may arrive after another frame of sidebar reflow.
    if (heading && heading === pinned && stillPinned()) return;
    release();
    if (
      heading &&
      (explicit ||
        Math.abs(offset(heading)) < heading.getBoundingClientRect().height / 2)
    ) {
      pinned = heading;
      position = scrollY;
      document.documentElement.setAttribute("data-zui-chapter-pinned", "");
      observer.observe(heading);
      // Fonts and content above the target can shift it without resizing it.
      observer.observe(heading.closest("article")!);
    }
  }
  addEventListener("popstate", (event) => {
    // ZFB leaves native fragment jumps to the browser (null state). The URL
    // changes before :target and scrollY. Enter on the same link can repeat
    // this scroll without a hashchange. Adopt it on the next frame, leaving
    // the router's saved history positions alone.
    if (
      event.state !== null ||
      !location.hash ||
      !location.pathname.startsWith("/docs/")
    )
      return;
    const url = location.href;
    requestAnimationFrame(() => {
      if (location.href === url) remember(true);
    });
  });
  addEventListener("pageshow", (event) => {
    // A reload can precede the router's scrollend update. Honor the fragment
    // on explicit reloads, leaving back/forward scroll restoration intact.
    const [navigation] = performance.getEntriesByType(
      "navigation",
    ) as PerformanceNavigationTiming[];
    remember(!event.persisted && navigation?.type === "reload");
  });
  addEventListener("hashchange", () => remember());
  document.addEventListener("zfb:page-load", () => remember());
}

/**
 * The body-end islands this starter mounts. Currently just the preview
 * token panel bootstrap the header trigger opens.
 */
export function BodyEndIslands(): Description {
  return (
    <>
      <Island when="load" persist="site-motion">
        <SiteMotion />
      </Island>
      <script rawHtml={`(${keepChapterAnchor.toString()})()`} />
      {/* Capture pre-hydration clicks; the bootstrap drains this once it loads. */}
      <script rawHtml={previewTokenPanelCaptureScript()} />
      <Island when="load">
        <EngineRoutePreviewTokenPanelBootstrap />
      </Island>
    </>
  );
}
