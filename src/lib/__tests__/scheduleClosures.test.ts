import { expect, it } from "vitest";
import { initialScheduleFor, storeById } from "../stores";
import { createManualShift } from "../shiftOps";
import { isClosedInSchedule, removeClosedDayShifts, saveDateOverride } from "../scheduleClosures";

it("saving December 24–25 closures removes existing shifts and blocks restoring them", () => {
  const base = initialScheduleFor(storeById("shin"));
  const shifts = ["24", "25", "26"].map(day => createManualShift(base.employees[0].id, `2026-12-${day}`, 690, 900, 0));
  let schedule = { ...base, year: 2026, month: 12, shifts };
  schedule = saveDateOverride(schedule, { date: "2026-12-24", closed: true });
  schedule = saveDateOverride(schedule, { date: "2026-12-25", closed: true });
  expect(schedule.shifts.map(shift => shift.date)).toEqual(["2026-12-26"]);
  expect(isClosedInSchedule(schedule, "2026-12-25")).toBe(true);
  expect(removeClosedDayShifts({ ...schedule, shifts }).shifts).toEqual(schedule.shifts);
  expect(shifts).toHaveLength(3);
  const locked = { ...schedule, lockedAt: "issued" };
  expect(saveDateOverride(locked, { date: "2026-12-26", closed: true })).toBe(locked);
});
