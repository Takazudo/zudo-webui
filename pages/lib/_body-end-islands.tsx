// Shared by the standard home, chapters and SG routes through chromeBindings.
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
  function chapterHeading() {
    if (!location.hash || !location.pathname.startsWith("/docs/")) return null;
    // A router history swap restores the URL and scroll position without
    // necessarily restoring the browser's :target on the replacement node.
    const target = document.querySelector(selector + ":target");
    if (target) return target;
    try {
      const heading = document.getElementById(
        decodeURIComponent(location.hash.slice(1)),
      );
      return heading?.matches(selector) ? heading : null;
    } catch {
      return null;
    }
  }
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
    if (!heading?.isConnected || heading !== chapterHeading() || !stillPinned())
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
    if (position !== undefined && !pinned?.contains(document.activeElement))
      release();
  });
  function remember(explicit = false) {
    const heading = chapterHeading();
    // A late hashchange may arrive after another frame of sidebar reflow.
    if (heading && heading === pinned && stillPinned()) return;
    release();
    // Passive page events also run after a reader scroll or history restore.
    // Adopt only an already aligned target, within scroll rounding tolerance.
    if (heading && (explicit || Math.abs(offset(heading)) <= 1)) {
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
  // On a fresh deep link, reflow can move the heading out of the proximity
  // window before pageshow. Let early reader input cancel that initial jump.
  const initialUrl = location.href;
  const initial = new AbortController();
  if (location.hash && location.pathname.startsWith("/docs/")) {
    for (const type of ["wheel", "pointerdown", "keydown", "touchstart"]) {
      addEventListener(type, () => initial.abort(), {
        capture: true,
        passive: true,
        signal: initial.signal,
      });
    }
  }
  addEventListener("pageshow", (event) => {
    // A reload can precede the router's scrollend update. Honor the fragment
    // on explicit reloads, leaving back/forward scroll restoration intact.
    const [navigation] = performance.getEntriesByType(
      "navigation",
    ) as PerformanceNavigationTiming[];
    const direct =
      (navigation?.type === "navigate" || navigation?.type === "reload") &&
      location.href === initialUrl &&
      !initial.signal.aborted;
    initial.abort();
    remember(!event.persisted && direct);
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
