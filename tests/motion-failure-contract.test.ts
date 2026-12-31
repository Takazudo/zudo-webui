import { afterEach, beforeEach, expect, test, vi } from "vitest";
import {
  TransitionBeforePreparationEvent,
  TransitionBeforeSwapEvent,
} from "@takazudo/zfb-runtime";
import { installMotion, type MotionOptions } from "../ui/motion";

let dispose: () => void;
let indicator: HTMLElement;
const afterSwap = vi.fn();

beforeEach(() => {
  vi.useFakeTimers();
  afterSwap.mockClear();
  indicator = document.createElement("div");
  indicator.hidden = true;
  document.body.append(indicator);
});

afterEach(() => {
  dispose();
  indicator.remove();
  vi.useRealTimers();
});

function install(prepare?: MotionOptions["prepare"]) {
  dispose = installMotion({ indicator, prepare, afterSwap });
}

function request() {
  const controller = new AbortController();
  const event = new TransitionBeforePreparationEvent(
    new URL("https://example.test/"),
    new URL("https://example.test/article/"),
    "forward",
    "push",
    undefined,
    undefined,
    document,
    controller.signal,
    undefined,
    async (navigation) => {
      navigation.newDocument =
        document.implementation.createHTMLDocument("記事");
    },
  );
  document.dispatchEvent(event);
  return { controller, event };
}

// The fixture drives router events. Motion itself must claim the swap and
// release ownership after one commit, even when another after-swap arrives.
async function navigate() {
  const { event } = request();
  await event.loader();
  const swap = new TransitionBeforeSwapEvent(event, {
    skipTransition: vi.fn(),
  } as unknown as ViewTransition);
  const commit = vi.fn();
  swap.swap = commit;
  document.dispatchEvent(swap);
  swap.swap();
  document.dispatchEvent(new Event("zfb:after-swap"));
  document.dispatchEvent(new Event("zfb:after-swap"));
  expect(commit).toHaveBeenCalledTimes(1);
  expect(afterSwap).toHaveBeenCalledTimes(1);
  vi.advanceTimersByTime(120);
  expect(indicator.hidden).toBe(true);
}

test.each([0, 120])(
  "a prepared loader rejecting after %i ms releases its request",
  async (delay) => {
    const load = Promise.withResolvers<void>();
    const error = new Error("記事の取得に失敗しました");
    install(
      vi
        .fn<NonNullable<MotionOptions["prepare"]>>()
        .mockImplementationOnce((event) => {
          event.loader = () => load.promise;
        }),
    );
    const { event } = request();
    const pending = event.loader();
    vi.advanceTimersByTime(delay);
    expect(indicator.hidden).toBe(delay < 120);
    load.reject(error);
    await expect(pending).rejects.toBe(error);
    expect(indicator.hidden).toBe(true);
    vi.advanceTimersByTime(120);
    expect(indicator.hidden).toBe(true);
    const stale = new TransitionBeforeSwapEvent(event, {} as ViewTransition);
    const original = stale.swap;
    document.dispatchEvent(stale);
    expect(stale.swap).toBe(original);
    await navigate();
  },
);

test.each(["resolve", "reject"] as const)(
  "a late %s and untagged abort cannot clear the next indicator",
  async (outcome) => {
    const old = Promise.withResolvers<void>();
    install((event) => {
      event.loader = () => old.promise;
    });
    const first = request();
    const pending = first.event.loader();
    vi.advanceTimersByTime(120);
    expect(indicator.hidden).toBe(false);
    first.controller.abort();
    expect(indicator.hidden).toBe(true);
    const next = request();
    vi.advanceTimersByTime(119);
    expect(indicator.hidden).toBe(true);
    vi.advanceTimersByTime(1);
    expect(indicator.hidden).toBe(false);
    if (outcome === "reject") {
      const error = new Error("superseded");
      old.reject(error);
      await expect(pending).rejects.toBe(error);
    } else {
      old.resolve();
      await pending;
    }
    document.dispatchEvent(new Event("zfb:navigation-aborted"));
    expect(indicator.hidden).toBe(false);
    next.controller.abort();
    expect(indicator.hidden).toBe(true);
    expect(afterSwap).not.toHaveBeenCalled();
  },
);

test("reinstall removes the old listeners and disposal cancels an outstanding timer", async () => {
  const previous = vi.fn();
  install(previous);
  const first = request();
  vi.advanceTimersByTime(120);
  expect(indicator.hidden).toBe(false);
  const current = vi.fn();
  install(current);
  expect(indicator.hidden).toBe(true);
  const second = request();
  vi.advanceTimersByTime(120);
  first.controller.abort();
  expect(indicator.hidden).toBe(false);
  second.controller.abort();
  await navigate();
  request();
  dispose();
  request();
  vi.advanceTimersByTime(120);
  expect(previous).toHaveBeenCalledTimes(1);
  expect(current).toHaveBeenCalledTimes(3);
  expect(indicator.hidden).toBe(true);
});

test("a synchronous prepare failure leaves no delayed busy indicator", async () => {
  const failure = new Error("prepare failed");
  const prepare = vi.fn().mockImplementationOnce(() => {
    throw failure;
  });
  install(prepare);
  expectPrepareError(failure);
  expect(prepare).toHaveBeenCalledTimes(1);
  vi.advanceTimersByTime(120);
  const hiddenAfterFailure = indicator.hidden;
  await navigate();
  expect(hiddenAfterFailure).toBe(true);
});

function expectPrepareError(failure: Error) {
  let reported: unknown;
  // EventTarget may report a listener exception to Window or propagate it.
  function onError(event: ErrorEvent) {
    if (event.error === failure) {
      reported = event.error;
      event.preventDefault();
    }
  }
  window.addEventListener("error", onError);
  try {
    request();
  } catch (error) {
    reported = error;
  } finally {
    window.removeEventListener("error", onError);
  }
  expect(reported).toBe(failure);
}

test("a throwing prepare cannot cancel a reentrant request", async () => {
  const failure = new Error("outer prepare failed");
  let next!: ReturnType<typeof request>;
  install(
    vi.fn().mockImplementationOnce(() => {
      next = request();
      throw failure;
    }),
  );
  expectPrepareError(failure);
  vi.advanceTimersByTime(119);
  expect(indicator.hidden).toBe(true);
  vi.advanceTimersByTime(1);
  expect(indicator.hidden).toBe(false);
  next.controller.abort();
  expect(indicator.hidden).toBe(true);
  await navigate();
});
