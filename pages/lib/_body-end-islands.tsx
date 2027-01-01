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
  let pending: Element | undefined;
  let traversal: { url: string; y: number } | undefined;
  let clamped: number | undefined;
  function scrollLimit() {
    const root = document.documentElement;
    return root.scrollHeight - root.clientHeight;
  }
  let position: number | undefined;
  function stillPinned() {
    if (position === undefined) return false;
    if (position === scrollY) return true;
    // A shorter chapter can force the viewport up to its new scroll limit
    // before ResizeObserver runs. Only that clamp counts as the same position.
    const limit = scrollLimit();
    return position > limit && Math.abs(scrollY - limit) <= 1;
  }
  const observer = new ResizeObserver(() => {
    const heading = pinned ?? pending;
    if (!heading?.isConnected || heading !== chapterHeading() || !stillPinned())
      return;
    if (
      document.activeElement !== document.body &&
      !heading.contains(document.activeElement)
    )
      return;
    // A short initial layout can truncate the saved offset. Restore that
    // exact offset once it fits, including any distance the reader moved.
    if (pending) {
      if (position !== scrollY) return release();
      if (clamped !== undefined) {
        if (scrollLimit() < clamped) return;
        scrollTo({ top: clamped, behavior: "instant" });
        clamped = undefined;
        position = scrollY;
      }
      if (Math.abs(offset(heading)) <= 1) remember();
      return;
    }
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
    pending = undefined;
    pinned = undefined;
    clamped = undefined;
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
      !(pinned ?? pending)?.contains(document.activeElement)
    )
      release();
  });
  function remember(explicit = false, restoring = false) {
    const heading = chapterHeading();
    // A late hashchange may arrive after another frame of sidebar reflow.
    if (heading && heading === pinned && stillPinned()) return;
    if (
      heading &&
      heading === pending &&
      !explicit &&
      position === scrollY &&
      Math.abs(offset(heading)) > 1
    )
      return;
    release();
    // Passive page events also run after a reader scroll or history restore.
    // Adopt only an already aligned target, within scroll rounding tolerance.
    if (heading) {
      if (explicit || Math.abs(offset(heading)) <= 1) {
        pinned = heading;
        document.documentElement.setAttribute("data-zui-chapter-pinned", "");
      } else if (restoring) {
        pending = heading;
      } else return;
      position = scrollY;
      observer.observe(heading);
      // Fonts and content above the target can shift it without resizing it.
      observer.observe(heading.closest("article")!);
    }
  }
  addEventListener("popstate", (event) => {
    // Capture the destination entry before scrollend records a shorter layout.
    const y = event.state?.scrollY;
    traversal = Number.isFinite(y) ? { url: location.href, y } : undefined;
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
  const [navigation] = performance.getEntriesByType(
    "navigation",
  ) as PerformanceNavigationTiming[];
  const initialUrl = location.href;
  // Capture before the router seeds scroll and scrollend rewrites history.
  const saved =
    navigation?.type === "back_forward" && chapterHeading()
      ? history.state?.scrollY
      : undefined;
  const limit = Number.isFinite(saved) ? scrollLimit() : undefined;
  function recoverClamp(y: number, limit: number) {
    if (pending && y > limit && Math.abs(scrollY - limit) <= 1) clamped = y;
  }
  let initial = true;
  function cancelRestore() {
    initial = false;
    traversal = undefined;
    if (pending) release();
  }
  for (const type of ["wheel", "pointerdown", "keydown", "touchstart"]) {
    addEventListener(type, cancelRestore, { capture: true, passive: true });
  }
  addEventListener("pageshow", (event) => {
    // A reload can precede the router's scrollend update. Honor the fragment
    // on explicit reloads, leaving back/forward scroll restoration intact.
    const untouched = initial && location.href === initialUrl;
    const direct =
      untouched &&
      (navigation?.type === "navigate" || navigation?.type === "reload");
    initial = false;
    remember(
      !event.persisted && direct,
      event.persisted || (untouched && navigation?.type === "back_forward"),
    );
    if (untouched && !event.persisted && limit !== undefined)
      recoverClamp(saved, limit);
  });
  addEventListener("hashchange", () => remember());
  document.addEventListener("zfb:page-load", () => {
    const entry = traversal;
    traversal = undefined;
    if (entry?.url !== location.href) return remember();
    remember(false, true);
    if (pending) recoverClamp(entry.y, scrollLimit());
  });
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
