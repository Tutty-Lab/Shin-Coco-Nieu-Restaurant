import { describe, expect, it } from "vitest";
import { employmentPeriodError, updateEmployeeInSchedule } from "../employeePeriod";
import { initialScheduleFor, storeById } from "../stores";
import { createManualShift } from "../shiftOps";

describe("employment period settings", () => {
  it("rejects invalid calendar dates and reversed periods, allows empty dates", () => {
    expect(employmentPeriodError("2026-02-30", "")).toBeTruthy();
    expect(employmentPeriodError("2026-07-15", "2026-07-14")).toBeTruthy();
    expect(employmentPeriodError("2026-07-15", "2026-07-15")).toBeNull();
    expect(employmentPeriodError("", "")).toBeNull();
  });

  it("immediately removes existing shifts outside saved dates, retaining both boundary days", () => {
    const base = initialScheduleFor(storeById("shin"));
    const id = base.employees[0].id;
    const shifts = ["14", "15", "20", "21"].map(day => createManualShift(id, `2026-07-${day}`, 660, 960, 0));
    const other = createManualShift(base.employees[1].id, "2026-07-14", 660, 960, 0);
    const next = updateEmployeeInSchedule({ ...base, shifts: [...shifts, other] }, id, {
      startDate: "2026-07-15", endDate: "2026-07-20",
    });
    expect(next.shifts.map(shift => shift.date)).toEqual(["2026-07-15", "2026-07-20", "2026-07-14"]);
    expect(next.employees[0].startDate).toBe("2026-07-15");
    expect(shifts).toHaveLength(4);
    const locked = { ...base, lockedAt: "2026-07-01" };
    expect(updateEmployeeInSchedule(locked, id, { startDate: "2026-07-15" })).toBe(locked);
  });
});
