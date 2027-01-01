import { expect, test, vi } from "vitest";
import { h } from "@takazudo/zfb/zudo-react";
import { renderClient } from "@takazudo/zfb/zudo-react/testing";
import { journal, documents } from "../src/examples/reading";
import { patterns } from "../src/examples/drawing";
import * as notices from "../ui/notice";

function input(field: HTMLInputElement | HTMLTextAreaElement, value: string) {
  field.value = value;
  field.dispatchEvent(new Event("input", { bubbles: true }));
}

for (const product of ["team", "pattern"]) {
  test(
    product +
      " associates each validation message with its own field until corrected",
    async () => {
      const team = product === "team";
      // Inspect the opt-in at the example boundary, still rendering the real Notice.
      const notice = vi.spyOn(notices, "Notice");
      const view = renderClient(
        h(() => {
          const render = team ? journal(() => {}) : patterns();
          return h(
            "main",
            null,
            ...["first", "second"].map((id) => {
              const slots = render(id);
              return h(
                "section",
                { id },
                slots.actions,
                slots.feedback,
                team ? slots.work : slots.right!.content,
              );
            }),
          );
        }, null),
        { document },
      );
      try {
        await view.flush();
        expect(view.diagnostics).toEqual([]);
        const fields = Array.from(
          view.host.querySelectorAll<HTMLInputElement | HTMLTextAreaElement>(
            team ? ".ex-reply textarea" : 'input[inputmode="numeric"]',
          ),
        );
        expect(fields).toHaveLength(2);
        const action = view.host.querySelector<HTMLButtonElement>(
          team ? ".ex-reply button" : "button",
        )!;
        function cleared() {
          for (const field of fields) {
            expect(field.getAttribute("aria-invalid")).toBe("false");
            expect(field.hasAttribute("aria-describedby")).toBe(false);
          }
          expect(
            view.host.querySelector(".zui-notice[data-tone=error]"),
          ).toBeNull();
        }
        cleared();
        const ids = new Set<string>();
        for (let round = 0; round < 2; round++) {
          if (team) {
            action.focus();
            action.click();
          } else input(fields[0], round === 0 ? "abc" : "");
          await view.flush();
          if (team) expect(document.activeElement).toBe(fields[0]);
          else expect(action.disabled).toBe(true);
          for (const field of fields) {
            expect(field.getAttribute("aria-invalid")).toBe("true");
            const id = field.getAttribute("aria-describedby")!;
            expect(id).toBeTruthy();
            ids.add(id);
            const target = document.getElementById(id);
            expect(target).toBe(
              field
                .closest("main > section")!
                .querySelector(".zui-notice[data-tone=error]"),
            );
            expect(target?.textContent).toContain(
              team ? "コメントを入力" : "整数を入力",
            );
            expect(notice).toHaveBeenCalledWith(
              expect.objectContaining({
                id,
                "data-zui-notice-kind": "input-error",
              }),
            );
          }
          expect(ids.size).toBe(2);
          input(fields[0], team ? "音" : "398");
          await view.flush();
          cleared();
          if (team) {
            action.click();
            await view.flush();
            expect(
              view.host.querySelector(".ex-comments")?.textContent,
            ).toContain("あなた　音");
          } else expect(action.disabled).toBe(false);
        }
        expect(view.diagnostics).toEqual([]);
      } finally {
        view.dispose();
        notice.mockRestore();
      }
    },
  );
}

test("a failed document save remains an ordinary error", async () => {
  const view = renderClient(
    h(() => {
      const doc = documents()("doc");
      return h("main", null, doc.actions, doc.feedback, doc.work);
    }, null),
    { document },
  );
  try {
    await view.flush();
    view.host.querySelector("button")!.click();
    await view.flush();
    expect(view.host.textContent).toContain("再試行");
    const alert = view.host.querySelector('[role="alert"]')!;
    expect(alert.textContent).toContain("保存に失敗");
    expect(alert.getAttribute("data-tone")).toBe("error");
    expect(alert.hasAttribute("data-zui-notice-kind")).toBe(false);
    view.host.querySelectorAll("button")[1].click();
    await view.flush();
    expect(view.host.querySelector('[role="alert"]')).toBeNull();
    expect(view.host.textContent).toContain("このページを保存しました");
    expect(view.diagnostics).toEqual([]);
  } finally {
    view.dispose();
  }
});
