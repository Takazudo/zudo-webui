import { test, expect, type Page } from "@playwright/test";

const chapter = "/docs/getting-started/";
const mobile = { width: 390, height: 844 };
const desktop = { width: 1440, height: 900 };
const snippet = 'const sample = "' + "example ".repeat(20) + '";';

// Change only the article in the served HTML. The real router, fonts, CSS,
// heading offsets and snippet enhancer run before any assertions.
async function fixture(page: Page) {
  const paragraph =
    "<p>" +
    "操作を選択すると、表示中の項目が切り替わります。".repeat(3) +
    "</p>";
  const block = '<pre class="hi-root"><code>' + snippet + "</code></pre>";
  await page.route("**" + chapter + "*", async (route) => {
    const long = new URL(route.request().url()).searchParams.has("long");
    const response = await route.fetch();
    const body = (await response.text()).replace(
      /(<article\b[^>]*>)[\s\S]*?<\/article>/,
      "$1<h1>操作の確認</h1>" +
        paragraph.repeat(long ? 45 : 4) +
        '<h2 id="tree">階層の操作<a class="hash-link" href="#tree" aria-label="見出しへのリンク"></a></h2>' +
        paragraph.repeat(3) +
        block.repeat(long ? 0 : 9) +
        paragraph.repeat(long ? 10 : 5) +
        "</article>",
    );
    await route.fulfill({ response, body });
  });
}

test.use({ viewport: mobile });
test.beforeEach(async ({ page }) => fixture(page));

test.describe("coarse snippet actions", () => {
  test.use({
    hasTouch: true,
    permissions: ["clipboard-read", "clipboard-write"],
  });
  for (const colorScheme of ["light", "dark"] as const) {
    test(
      colorScheme +
        " shows all controls before interaction and accepts edge taps",
      async ({ page }) => {
        await page.emulateMedia({ colorScheme });
        await page.goto(chapter);
        const actions = page.locator("article .code-btn");
        await expect(actions).toHaveCount(18);
        const metrics = await actions.evaluateAll((buttons) =>
          buttons.map((button) => {
            const group = button.parentElement!;
            const pre = group.previousElementSibling!;
            button.scrollIntoView({ block: "center", behavior: "instant" });
            const box = button.getBoundingClientRect();
            const hit = [-20, 20].every((x) =>
              [-20, 20].every((y) =>
                button.contains(
                  document.elementFromPoint(
                    box.x + box.width / 2 + x,
                    box.y + box.height / 2 + y,
                  ),
                ),
              ),
            );
            return {
              opacity: getComputedStyle(group).opacity,
              size: Math.min(box.width, box.height) >= 44,
              hit,
              clear:
                group.getBoundingClientRect().bottom <=
                pre.getBoundingClientRect().top,
              named: !!button.getAttribute("aria-label"),
            };
          }),
        );
        expect(metrics).toEqual(
          Array(18).fill({
            opacity: "1",
            size: true,
            hit: true,
            clear: true,
            named: true,
          }),
        );
        const wrap = page.locator(".code-btn-wrap").first();
        await wrap.tap({ position: { x: 2, y: 22 } });
        await expect(page.locator("article pre.word-wrap")).toHaveCount(9);
        await expect(wrap).toHaveAttribute("aria-pressed", "true");
        await page
          .locator(".code-btn-copy")
          .first()
          .tap({ position: { x: 42, y: 22 } });
        await expect
          .poll(() => page.evaluate(() => navigator.clipboard.readText()))
          .toBe(snippet);
        await expect(page.locator(".code-buttons").last()).toHaveCSS(
          "opacity",
          "1",
        );
        expect(
          await page.evaluate(() => document.documentElement.scrollWidth),
        ).toBe(mobile.width);
      },
    );
  }
});

async function expectHeading(page: Page) {
  await page.evaluate(async () => {
    await document.fonts.ready;
    await new Promise(requestAnimationFrame);
    // The sidebar can keep changing the article width after the resize event.
    await Promise.allSettled(
      document
        .getAnimations()
        .filter((animation) => animation instanceof CSSTransition)
        .map((animation) => animation.finished),
    );
    await new Promise(requestAnimationFrame);
  });
  await expect
    .poll(() =>
      page.locator("#tree").evaluate((el) => {
        const rect = el.getBoundingClientRect();
        return (
          rect.top >=
            document.querySelector("[data-header]")!.getBoundingClientRect()
              .bottom && rect.bottom <= innerHeight
        );
      }),
    )
    .toBe(true);
}

test("a pinned chapter fragment survives reflow, reload and repeat navigation", async ({
  page,
}) => {
  const url = chapter + "#tree";
  await page.goto(url);
  await expectHeading(page);
  await page.setViewportSize(desktop);
  await expectHeading(page);
  await page.reload();
  await expectHeading(page);
  await page.setViewportSize(mobile);
  await expectHeading(page);
  await page.setViewportSize(desktop);
  await page.goto(url);
  await expectAligned(page);
  await page.reload();
  await expectHeading(page);
});

test("reading away from a fragment preserves keyboard focus and scroll intent", async ({
  page,
}) => {
  await page.goto(chapter + "#tree");
  await expectHeading(page);
  await page.keyboard.press("Tab");
  await expect(page.locator("#tree a")).toBeFocused();
  await page.keyboard.press("Tab");
  // Chromium includes a horizontally scrollable pre in the tab order.
  if (await page.locator("article pre:focus").count())
    await page.keyboard.press("Tab");
  const wrap = page.locator(".code-btn-wrap").first();
  await expect(wrap).toBeFocused();
  await expect(page.locator("html")).toHaveCSS("overflow-anchor", "auto");
  await expect(page.locator(".code-buttons").first()).toHaveCSS("opacity", "1");
  await page.keyboard.press("Space");
  await expect(wrap).toHaveAttribute("aria-pressed", "true");
  await page.evaluate(() => window.scrollTo(0, 0));
  await page.setViewportSize(desktop);
  await expect(wrap).toBeFocused();
  await expect(page.locator("html")).toHaveCSS("overflow-anchor", "auto");

  await page.evaluate(() => new Promise(requestAnimationFrame));
  expect(await page.evaluate(() => scrollY)).toBe(0);
});

test("a small manual scroll releases the pinned heading", async ({ page }) => {
  await page.goto(chapter + "#tree");
  await expectHeading(page);
  const target = await page.evaluate(() => {
    const y = scrollY + 16;
    scrollTo(0, y);
    return y;
  });
  await page.evaluate(
    () =>
      new Promise((resolve) =>
        requestAnimationFrame(() => requestAnimationFrame(resolve)),
      ),
  );
  expect(await page.evaluate(() => scrollY)).toBe(target);
});

test("enlarged chapter headings clear the scaled sticky header", async ({
  page,
}) => {
  await page.addInitScript(() => {
    document.addEventListener("DOMContentLoaded", () => {
      document.documentElement.style.fontSize = "24px";
    });
  });
  await page.goto(chapter + "#tree");
  await expect(page.locator("html")).toHaveCSS("font-size", "24px");
  await expectHeading(page);
  await page.setViewportSize(desktop);
  await expectHeading(page);
  await page.reload();
  await expectHeading(page);
});

for (const root of [16, 20, 24]) {
  test(
    "long chapter keeps its fragment when the browser clamps scroll at " +
      root +
      "px",
    async ({ page }) => {
      await page.addInitScript((size) => {
        document.addEventListener("DOMContentLoaded", () => {
          document.documentElement.style.fontSize = size + "px";
        });
      }, root);
      await page.goto(chapter + "?long#tree");
      await expectHeading(page);
      const initial = await page.evaluate(() => scrollY);
      await page.setViewportSize(desktop);
      await expectHeading(page);
      expect(initial).toBeGreaterThan(
        await page.evaluate(
          () => document.documentElement.scrollHeight - innerHeight,
        ),
      );
      await page.reload();
      await expectHeading(page);
      await page.setViewportSize(mobile);
      await expectHeading(page);
    },
  );
}

test("manual scrolling releases the long chapter before reflow", async ({
  page,
}) => {
  await page.goto(chapter + "?long#tree");
  await expectHeading(page);
  await page.mouse.wheel(0, -150);
  await expect(page.locator("#tree")).toBeInViewport();
  await expect
    .poll(() =>
      page.locator("#tree").evaluate((el) => el.getBoundingClientRect().top),
    )
    .toBeGreaterThan(160);
  await page.setViewportSize(desktop);
  await page.evaluate(async () => {
    await new Promise(requestAnimationFrame);
    await Promise.allSettled(
      document
        .getAnimations()
        .filter((a) => a instanceof CSSTransition)
        .map((a) => a.finished),
    );
    await new Promise(requestAnimationFrame);
  });
  expect(
    await page
      .locator("#tree")
      .evaluate((el) => el.getBoundingClientRect().bottom),
  ).toBeLessThan(0);
});

const tablet = { width: 1073, height: 900 };
for (const colorScheme of ["light", "dark"] as const) {
  for (const root of [16, 20, 24]) {
    test(`tablet chapter resize at ${root}px in ${colorScheme}`, async ({
      page,
    }) => {
      await page.emulateMedia({ colorScheme });
      await page.addInitScript((size) => {
        document.addEventListener("DOMContentLoaded", () => {
          document.documentElement.style.fontSize = size + "px";
        });
      }, root);
      for (const query of ["", "?long"]) {
        await page.setViewportSize(tablet);
        await page.goto(chapter + query + "#tree");
        await expectHeading(page);
        await page.setViewportSize(desktop);
        await expectHeading(page);
        const delta = await page
          .locator("#tree")
          .evaluate(
            (el) =>
              el.getBoundingClientRect().top -
              parseFloat(getComputedStyle(el).scrollMarginTop),
          );
        expect(Math.abs(delta)).toBeLessThanOrEqual(1);
      }
    });
  }
}

test("tablet resize retains fragment focus and releases on reader scroll", async ({
  page,
}) => {
  await page.setViewportSize(tablet);
  await page.goto(chapter + "#tree");
  await expectHeading(page);
  await page.keyboard.press("Tab");
  const link = page.locator("#tree a");
  await expect(link).toBeFocused();
  await page.setViewportSize(desktop);
  await expectHeading(page);
  await expect(link).toBeFocused();
  await page.mouse.move(720, 450);
  await page.mouse.wheel(0, 200);
  await expect(link).not.toBeInViewport();
  await expect(page.locator("html")).toHaveCSS("overflow-anchor", "auto");
  await page.setViewportSize(tablet);
  await expect(link).toBeFocused();
  await expect(link).not.toBeInViewport();
});

async function expectAligned(page: Page) {
  await expectHeading(page);
  const delta = await page
    .locator("#tree")
    .evaluate(
      (el) =>
        el.getBoundingClientRect().top -
        parseFloat(getComputedStyle(el).scrollMarginTop),
    );
  expect(Math.abs(delta)).toBeLessThanOrEqual(1);
}

test.describe("same-document chapter navigation", () => {
  test.use({ reducedMotion: "reduce" });
  for (const colorScheme of ["light", "dark"] as const) {
    for (const size of [16, 20, 24]) {
      test(`Enter during reflow at ${size}px in ${colorScheme}`, async ({
        page,
      }) => {
        await page.emulateMedia({ colorScheme });
        await page.addInitScript((root) => {
          document.addEventListener("DOMContentLoaded", () => {
            document.documentElement.style.fontSize = root + "px";
          });
        }, size);
        for (const delay of [0, 80, 400]) {
          await test.step(`activate the focused heading after ${delay}ms`, async () => {
            await page.setViewportSize(mobile);
            await page.goto(chapter + "?long#tree");
            await expectAligned(page);
            await page.keyboard.press("Tab");
            await expect(page.locator("#tree a")).toBeFocused();
            await page.setViewportSize(desktop);
            if (delay) await page.waitForTimeout(delay);
            await page.keyboard.press("Enter");
            await expectAligned(page);
          });
        }
      });
    }

    test(`early tablet fragment in ${colorScheme}`, async ({ page }) => {
      await page.emulateMedia({ colorScheme });
      await page.setViewportSize(tablet);
      await page.addInitScript(() => {
        document.addEventListener("DOMContentLoaded", () => {
          document.documentElement.style.fontSize = "24px";
        });
      });
      await page.goto(chapter + "?long");
      await page.goto(chapter + "?long#tree");
      await expectAligned(page);
    });
  }
});

for (const repeat of [false, true]) {
  test(`content wraps during ${repeat ? "repeat" : "first"} fragment navigation`, async ({
    page,
  }) => {
    await page.setViewportSize(tablet);
    await page.goto(chapter + (repeat ? "#tree" : ""));
    if (repeat) {
      await expectAligned(page);
      await page.keyboard.press("Tab");
      await expect(page.locator("#tree a")).toBeFocused();
    }
    // Make the race reproducible even when the sidebar transition finishes
    // between browser commands. Reflow once at activation and once after the
    // native scroll, before the browser dispatches the next frame.
    await page.locator("#tree").evaluate((heading, repeat) => {
      const grow = () => {
        const paragraph = heading.previousElementSibling!;
        heading.before(paragraph.cloneNode(true));
      };
      if (repeat) {
        heading.querySelector("a")!.addEventListener("click", () => {
          grow();
          requestAnimationFrame(grow);
        });
      } else {
        location.hash = heading.id;
        grow();
      }
    }, repeat);
    if (repeat) await page.keyboard.press("Enter");
    await expectAligned(page);
    await expect(page.locator("html")).toHaveCSS("overflow-anchor", "none");
    await page.setViewportSize(desktop);
    await expectAligned(page);
    await page.mouse.wheel(0, 200);
    await expect(page.locator("html")).toHaveCSS("overflow-anchor", "auto");
    await expect(page.locator("#tree")).not.toBeInViewport();
  });
}

test("density frame keeps control sizes when prose grows and follows system colors", async ({
  page,
}) => {
  await page.setViewportSize(desktop);
  await page.goto("/components/density/");
  const frame = page.frameLocator("iframe").first();
  const html = frame.locator("html");
  await expect(html).toHaveAttribute("data-sg-preview-hydrated", "1");
  for (const colorScheme of ["dark", "light"] as const) {
    await page.emulateMedia({ colorScheme });
    await expect(html).toHaveAttribute("data-theme", colorScheme);
    for (const root of [16, 20, 24]) {
      await html.evaluate((el, px) => (el.style.fontSize = px + "px"), root);
      const prose = frame.locator(".zui-prose");
      const buttons = frame.locator(".zui-action");
      for (const scale of [1, 1.5]) {
        await prose.evaluate(
          (el, scale) =>
            (el.style.fontSize = scale === 1 ? "" : 1.0625 * scale + "rem"),
          scale,
        );
        await expect(prose).toHaveCSS(
          "font-size",
          1.0625 * scale * root + "px",
        );
        await expect(buttons.first()).toHaveCSS(
          "min-height",
          1.75 * root + "px",
        );
        await expect(buttons.last()).toHaveCSS(
          "min-height",
          2.25 * root + "px",
        );
      }
    }
  }
});

test("a direct tablet fragment survives reflow before pageshow", async ({
  page,
}) => {
  await page.setViewportSize(tablet);
  await page.emulateMedia({ colorScheme: "dark" });
  await page.addInitScript(() => {
    document.addEventListener("DOMContentLoaded", () => {
      document.documentElement.style.fontSize = "20px";
    });
    // Simulate the content above the article shrinking between native
    // fragment placement and the host's first chance to adopt the target.
    addEventListener("load", () => {
      const article =
        document.querySelector<HTMLElement>("article.zd-content")!;
      const target = article.querySelector<HTMLElement>("#tree")!;
      // Establish the pre-reflow layout before invalidating the margin.
      const top = target.getBoundingClientRect().top;
      article.style.marginTop = "-64px";
      article.dataset.initialShift = String(
        top - target.getBoundingClientRect().top,
      );
    });
  });
  for (const query of ["", "?long"]) {
    await page.setViewportSize(tablet);
    await page.goto(chapter + query + "#tree");
    await expect(page.locator("article.zd-content")).toHaveAttribute(
      "data-initial-shift",
      "64",
    );
    await expectAligned(page);
    await page.setViewportSize(desktop);
    await expectAligned(page);
  }
});

async function readPastHeading(page: Page) {
  const y = await page.evaluate(() => scrollY + 8);
  await page.mouse.move(550, 350);
  await page.mouse.wheel(0, 8);
  await expect.poll(() => page.evaluate(() => scrollY)).toBe(y);
  return y;
}

async function expectReadingPosition(page: Page, y: number) {
  await expectHeading(page);
  expect(await page.evaluate(() => scrollY)).toBe(y);
  await expect(page.locator("html")).not.toHaveAttribute(
    "data-zui-chapter-pinned",
  );
}

test("a near heading wheel scroll before pageshow survives page load", async ({
  page,
}) => {
  await page.setViewportSize(tablet);
  // Keep load pending while Chromium places the fragment and accepts input.
  let resume!: () => void;
  const pending = new Promise<void>((resolve) => {
    resume = resolve;
  });
  await page.route("**/pending.png", async (route) => {
    await pending;
    await route.abort();
  });
  await page.addInitScript(() => {
    document.addEventListener("DOMContentLoaded", () => {
      const image = new Image();
      image.hidden = true;
      image.src = "/pending.png";
      document.body.append(image);
    });
  });
  await page.goto(chapter + "#tree", { waitUntil: "domcontentloaded" });
  let y: number;
  try {
    await expectAligned(page);
    y = await readPastHeading(page);
    expect(await page.evaluate(() => document.readyState)).toBe("interactive");
  } finally {
    resume();
  }
  await page.waitForLoadState("load");
  await expectReadingPosition(page, y);
});

test("history restores a near heading wheel scroll without re-pinning", async ({
  page,
}) => {
  await page.setViewportSize(tablet);
  await page.goto(chapter + "?long#tree");
  await expectAligned(page);
  const y = await readPastHeading(page);
  await expect.poll(() => page.evaluate(() => history.state?.scrollY)).toBe(y);
  await page.goto("/404.html");
  await page.goBack();
  await expect(page).toHaveURL(/\?long#tree$/);
  await expectReadingPosition(page, y);
});

for (const moved of [false, true]) {
  test(
    "product navigation restores the " +
      (moved ? "reader position" : "chapter anchor") +
      " across resize",
    async ({ page }) => {
      // Exercise the real article and header through the router's document swap.
      await page.unroute("**" + chapter + "*");
      await page.setViewportSize(tablet);
      await page.emulateMedia({ colorScheme: "dark" });
      await page.addInitScript(() => {
        document.addEventListener("DOMContentLoaded", () => {
          document.documentElement.style.fontSize = "20px";
        });
      });
      const url = chapter + "layout/#tree";
      await page.goto(url);
      await expectAligned(page);
      const y = moved
        ? await readPastHeading(page)
        : await page.evaluate(() => scrollY);
      await expect
        .poll(() => page.evaluate(() => history.state?.scrollY))
        .toBe(y);
      await page.locator('a[data-nav-category="products"]:visible').click();
      await expect(page).toHaveURL(/\/docs\/products\/$/);
      // A URL change alone doesn't establish that the new article is ready.
      await expect(page.locator("article h1")).toHaveText("製品別の作例");
      await page.goBack();
      await expect(page).toHaveURL(url);
      const heading = page.locator("article h2#tree");
      await expect(heading).toBeVisible();
      if (moved) await expectReadingPosition(page, y);
      else {
        await expectAligned(page);
        await expect(page.locator("html")).toHaveAttribute(
          "data-zui-chapter-pinned",
        );
      }
      // Motion focuses the replacement heading on a client swap. Native
      // history can instead restore :target and leave focus on the body.
      const focus = await heading.evaluate((el) => ({
        active: document.activeElement === el,
        native:
          el.matches(":target") && document.activeElement === document.body,
      }));
      expect(focus.active || focus.native).toBe(true);
      for (const size of [desktop, mobile]) {
        await page.setViewportSize(size);
        if (!moved) {
          await expectAligned(page);
        } else {
          await page.evaluate(
            () =>
              new Promise((resolve) =>
                requestAnimationFrame(() => requestAnimationFrame(resolve)),
              ),
          );
          await expect(page.locator("html")).not.toHaveAttribute(
            "data-zui-chapter-pinned",
          );
          const distance = await page
            .locator("#tree")
            .evaluate((el) =>
              Math.abs(
                el.getBoundingClientRect().top -
                  parseFloat(getComputedStyle(el).scrollMarginTop),
              ),
            );
          expect(distance).toBeGreaterThan(1);
        }
      }
      if (focus.active && !moved) {
        await page.keyboard.press("Tab");
        await expect(heading.locator('a[href="#tree"]')).toBeFocused();
        await expectAligned(page);
      }
    },
  );
}

for (const route of ["native", "swap"]) {
  for (const moved of [false, true]) {
    test(`delayed font size after ${route} history preserves ${moved ? "reading position" : "anchor"}`, async ({
      page,
    }) => {
      await page.setViewportSize(tablet);
      // Disable browser scroll anchoring to isolate the restored history offset.
      await page.addInitScript(() => {
        document.addEventListener("DOMContentLoaded", () => {
          const root = document.documentElement;
          root.style.overflowAnchor = "none";
          const [navigation] = performance.getEntriesByType(
            "navigation",
          ) as PerformanceNavigationTiming[];
          if (navigation.type === "navigate") root.style.fontSize = "20px";
        });
        document.addEventListener("zfb:page-load", () => {
          document.documentElement.style.overflowAnchor = "none";
          document.documentElement.dataset.loadedPath = location.pathname;
        });
      });
      const url = chapter + "#tree";
      const html = page.locator("html");
      await page.goto(url);
      await expectAligned(page);
      const y = moved
        ? await readPastHeading(page)
        : await page.evaluate(() => scrollY);
      await expect
        .poll(() => page.evaluate(() => history.state?.scrollY))
        .toBe(y);
      if (route === "native") await page.goto("/404.html");
      else {
        await page.locator('a[data-nav-category="products"]:visible').click();
        await expect(html).toHaveAttribute(
          "data-loaded-path",
          "/docs/products/",
        );
        await html.evaluate((el) => (el.style.fontSize = "16px"));
      }
      await page.goBack();
      await expect(page).toHaveURL(url);
      await expect(html).toHaveAttribute("data-loaded-path", chapter);
      const navigation = await page.evaluate(() => {
        const [entry] = performance.getEntriesByType(
          "navigation",
        ) as PerformanceNavigationTiming[];
        return entry.type;
      });
      expect(navigation).toBe(route === "native" ? "back_forward" : "navigate");
      await expect(html).toHaveCSS("font-size", "16px");
      await page.evaluate(async () => {
        await document.fonts.ready;
        await new Promise(requestAnimationFrame);
      });
      expect(await page.evaluate(() => scrollY)).toBe(y);
      await expect(html).not.toHaveAttribute("data-zui-chapter-pinned");
      await html.evaluate((el) => (el.style.fontSize = "20px"));
      if (moved) await expectReadingPosition(page, y);
      else await expectAligned(page);
      await page.setViewportSize(desktop);
      if (moved) {
        await page.evaluate(
          () =>
            new Promise((resolve) =>
              requestAnimationFrame(() => requestAnimationFrame(resolve)),
            ),
        );
        expect(await page.evaluate(() => scrollY)).toBe(y);
        await expect(html).not.toHaveAttribute("data-zui-chapter-pinned");
      } else await expectAligned(page);
    });
  }
}

for (const timing of [
  "DOMContentLoaded",
  "after pageshow",
  "after router swap",
]) {
  for (const moved of [false, true]) {
    test(`clamped layout history restores ${moved ? "reader" : "anchor"} at 20px ${timing}`, async ({
      page,
    }) => {
      await page.unroute("**" + chapter + "*");
      await page.setViewportSize(tablet);
      await page.emulateMedia({ colorScheme: "dark" });
      await page.addInitScript((early) => {
        document.addEventListener("DOMContentLoaded", () => {
          const [navigation] = performance.getEntriesByType(
            "navigation",
          ) as PerformanceNavigationTiming[];
          if (early || navigation.type === "navigate")
            document.documentElement.style.fontSize = "20px";
        });
      }, timing === "DOMContentLoaded");
      const url = chapter + "layout/#tree";
      await page.goto(url);
      await expectAligned(page);
      const y = moved
        ? await readPastHeading(page)
        : await page.evaluate(() => scrollY);
      await expect
        .poll(() => page.evaluate(() => history.state?.scrollY))
        .toBe(y);
      const swap = timing === "after router swap";
      if (swap) {
        await page.locator('a[data-nav-category="products"]:visible').click();
        await expect(page.locator("article h1")).toHaveText("製品別の作例");
        await page.evaluate(() => {
          document.documentElement.style.fontSize = "16px";
          document.addEventListener("zfb:page-load", () => {
            document.documentElement.dataset.swappedPath = location.pathname;
          });
        });
      } else await page.goto("/docs/products/");
      await page.goBack();
      await expect(page).toHaveURL(url);
      if (swap) {
        // This listener survives a router swap, never a full document load.
        await expect(page.locator("html")).toHaveAttribute(
          "data-swapped-path",
          chapter + "layout/",
        );
        await expect(page.locator("html")).toHaveCSS("font-size", "16px");
      }
      if (timing !== "DOMContentLoaded") {
        // Let the router commit its truncated 16px scroll before the font grows.
        await expect
          .poll(() => page.evaluate(() => history.state?.scrollY))
          .toBeLessThan(y);
        await page.evaluate(() => {
          document.documentElement.style.fontSize = "20px";
        });
      }
      await expect.poll(() => page.evaluate(() => scrollY)).toBe(y);
      if (moved) await expectReadingPosition(page, y);
      else {
        await expectAligned(page);
        await page.setViewportSize(mobile);
        await expectAligned(page);
      }
    });
  }
}
