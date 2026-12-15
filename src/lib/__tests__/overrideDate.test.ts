import { expect, it } from "vitest";
import { datesOfMonth } from "../demand";
import { overrideDateAfterMonthChange, overrideDateInMonth } from "../overrideDate";

it("moves stale November 24 to December 24 on month change", () => {
  const december = datesOfMonth(2026, 12);
  expect(overrideDateInMonth("2026-11-24", december)).toBe(false);
  expect(overrideDateAfterMonthChange("2026-11-24", december)).toBe("2026-12-24");
  expect(overrideDateAfterMonthChange("2026-12-25", december)).toBe("2026-12-25");
  expect(overrideDateAfterMonthChange("2026-01-31", datesOfMonth(2026, 2))).toBe("2026-02-28");
  expect(overrideDateInMonth("2026-02-30", datesOfMonth(2026, 2))).toBe(false);
});
