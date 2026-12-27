import { expect, test } from "vitest";
import { adjust } from "../ui/dialog/geometry";

for (const rem of [16, 20, 24]) {
  const box = { width: 560, height: 390, left: 100, top: 40 };
  const view = { width: 900, height: 640 };
  test("drag and resize bounds at " + rem, () => {
    expect(adjust(box, "move", -1000, -1000, view, rem)).toEqual({
      ...box,
      left: 0,
      top: 0,
    });
    expect(adjust(box, "move", 1000, 1000, view, rem)).toEqual({
      ...box,
      left: 340,
      top: 250,
    });
    expect(adjust(box, "resize", 1000, 1000, view, rem)).toEqual({
      ...box,
      width: 800,
      height: 600,
    });
    expect(adjust(box, "resize", -1000, -1000, view, rem)).toEqual({
      ...box,
      width: 18 * rem,
      height: 12 * rem,
    });
  });
}
