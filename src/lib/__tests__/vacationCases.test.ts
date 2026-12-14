// ============================================================================
// Alle Fälle, wie die App Urlaub (Nghỉ phép) zählt und gutschreibt – als Liste,
// damit man sie dem Chủ quán zeigen kann. Laden: Mo Ruhetag, Di–So offen,
// Feiertage geöffnet (Standard-Öffnungszeiten), Feiertage Baden-Württemberg.
// ============================================================================
import { describe, expect, it } from "vitest";
import type { Employee } from "../../types";
import { makeEmployee, makeWeekly } from "../sampleData";
import { DEFAULT_WORK_HOURS, resolveDay, type OverrideMap } from "../workHours";
import { datesOfMonth } from "../demand";
import { publicHolidays } from "../holidays";
import { weeklyBudgetMinutes } from "../contract";
import { vacationCreditMinutes, vacationDayMinutes, vacationDaysTaken, vacationSummaryFor } from "../vacation";

const wh = DEFAULT_WORK_HOURS;
const emp = (vacations: [string, string][], patch: Partial<Employee> = {}): Employee => ({
  ...makeEmployee("e1", "Test", "VOLLZEIT", 169),
  vacations: vacations.map(([start, end]) => ({ start, end })),
  ...patch,
});
const taken = (e: Employee, year = 2026, overrides: OverrideMap = {}) => vacationDaysTaken(e, year, wh, overrides);
const openDatesOf = (year: number, month: number, overrides: OverrideMap = {}) => {
  const holidays = publicHolidays(year);
  return datesOfMonth(year, month).filter((d) => !resolveDay(wh, d, holidays, overrides).closed);
};

describe("Những ngày KHÔNG bị trừ phép", () => {
  it("1. Ngày quán nghỉ cố định (Thứ 2) không bị trừ", () => {
    // Mo 07.09. – So 13.09.2026: Mo zu → Di–So = 6
    expect(taken(emp([["2026-09-07", "2026-09-13"]]))).toBe(6);
    expect(taken(emp([["2026-09-07", "2026-09-07"]]))).toBe(0);
  });

  it("2. Ngày quán đóng cửa (Ngày đặc biệt, VD 24–25) không bị trừ", () => {
    const closed: OverrideMap = {
      "2026-09-24": { date: "2026-09-24", closed: true },
      "2026-09-25": { date: "2026-09-25", closed: true },
    };
    const e = emp([["2026-09-22", "2026-09-26"]]); // Di–Sa = 5
    expect(taken(e)).toBe(5);
    expect(taken(e, 2026, closed)).toBe(3);
  });

  it("3. Ngày lễ không bị trừ (Weihnachten 25./26.12.)", () => {
    // Di 22.12. – So 27.12.: 25. + 26. Feiertag → 4
    expect(taken(emp([["2026-12-22", "2026-12-27"]]))).toBe(4);
  });

  it("4. Ngày nghỉ cố định của nhân viên không bị trừ", () => {
    const e = emp([["2026-09-08", "2026-09-13"]], {
      availableWeekdays: ["wednesday", "thursday", "friday", "saturday", "sunday"],
    }); // Di frei → Mi–So = 5
    expect(taken(e)).toBe(5);
  });

  it("5. Trước ngày vào làm / sau ngày nghỉ việc không bị trừ", () => {
    expect(taken(emp([["2026-09-08", "2026-09-13"]], { startDate: "2026-09-10" }))).toBe(4);
    expect(taken(emp([["2026-09-08", "2026-09-13"]], { endDate: "2026-09-09" }))).toBe(2);
  });

  it("6. Mỗi tuần trừ tối đa bằng số ngày làm/tuần", () => {
    expect(taken(emp([["2026-09-08", "2026-09-13"]], { maxDaysPerWeek: 5 }))).toBe(5);
    expect(taken(emp([["2026-09-08", "2026-09-13"]], { maxDaysPerWeek: 3 }))).toBe(3);
  });

  it("7. Hai đợt chồng ngày nhau không bị trừ hai lần", () => {
    expect(taken(emp([["2026-09-08", "2026-09-10"], ["2026-09-09", "2026-09-12"]]))).toBe(5);
  });
});

describe("Những ngày BỊ trừ phép", () => {
  it("8. Ngày người đó lẽ ra đi làm (quán mở) bị trừ, kể cả Thứ 7 và Chủ nhật", () => {
    expect(taken(emp([["2026-09-12", "2026-09-13"]]))).toBe(2);
  });

  it("9. Nghỉ nửa tuần thì trừ đúng số ngày đó", () => {
    expect(taken(emp([["2026-09-08", "2026-09-09"]]))).toBe(2);
  });

  it("10. Đợt nghỉ qua năm mới: mỗi năm trừ phần của năm đó", () => {
    // Di 29.12.2026 – So 03.01.2027: 2026 → 29, 30, 31 = 3; 2027 → 01.01. Feiertag, 02, 03 = 2
    const e = emp([["2026-12-29", "2027-01-03"]]);
    expect(taken(e, 2026)).toBe(3);
    expect(taken(e, 2027)).toBe(2);
  });
});

describe("Giờ được tính cho ngày phép (trừ khỏi định mức)", () => {
  const perDay = vacationDayMinutes(emp([]), wh); // 169 h/Monat → ≈ 39 h/Woche ÷ 6

  it("11. Mỗi ngày phép = giờ trung bình một ngày (giờ tuần ÷ số ngày làm/tuần)", () => {
    expect(Math.round(perDay)).toBe(390);
  });

  it("12. Ngày lễ trong đợt nghỉ: không trừ phép nhưng VẪN được tính giờ", () => {
    const e = emp([["2026-12-22", "2026-12-27"]]);
    expect(vacationCreditMinutes(e, openDatesOf(2026, 12), wh)).toBe(Math.round((6 * perDay) / 30) * 30);
  });

  it("13. Ngày quán đóng cửa trong đợt nghỉ: không được tính giờ", () => {
    const closed: OverrideMap = { "2026-09-24": { date: "2026-09-24", closed: true } };
    const e = emp([["2026-09-22", "2026-09-26"]]);
    expect(vacationCreditMinutes(e, openDatesOf(2026, 9, closed), wh)).toBe(Math.round((4 * perDay) / 30) * 30);
  });

  it("14. Đợt nghỉ qua hai tháng: mỗi tháng được tính giờ phần của tháng đó", () => {
    // Di 29.09. – So 04.10.: Sep 2 Tage, Okt 4 Tage
    const e = emp([["2026-09-29", "2026-10-04"]]);
    expect(vacationCreditMinutes(e, openDatesOf(2026, 9), wh)).toBe(Math.round((2 * perDay) / 30) * 30);
    expect(vacationCreditMinutes(e, openDatesOf(2026, 10), wh)).toBe(Math.round((4 * perDay) / 30) * 30);
  });

  it("15. Hợp đồng theo tuần: tuần nghỉ phép trọn thì tuần đó không xếp giờ", () => {
    const w: Employee = { ...makeWeekly("w1", "Woche", "VOLLZEIT", 39), vacations: [{ start: "2026-09-08", end: "2026-09-13" }] };
    const open = openDatesOf(2026, 9);
    const budget = weeklyBudgetMinutes(w, open, { first: "2026-09-01", last: "2026-09-30" }, wh);
    expect(budget.get("2026-09-07")).toBe(0);
    expect(budget.get("2026-09-14")).toBe(39 * 60);
  });
});

describe("Dòng Urlaub trên bảng chấm công", () => {
  it("16. Bảng tháng: số ngày phép và giờ phép, cộng với giờ làm = định mức", () => {
    const e = emp([["2026-09-08", "2026-09-13"]]);
    const perDay = vacationDayMinutes(e, wh);
    expect(vacationSummaryFor(e, datesOfMonth(2026, 9), wh)).toEqual({ days: 6, minutes: Math.round((6 * perDay) / 30) * 30 });
  });

  it("17. Bảng tuần: chỉ tính phần phép trong tuần đó; ngày quán đóng cửa không tính", () => {
    const e = emp([["2026-09-12", "2026-09-16"]]); // Sa, So | Mo zu, Di, Mi
    const woche1 = ["2026-09-07", "2026-09-08", "2026-09-09", "2026-09-10", "2026-09-11", "2026-09-12", "2026-09-13"];
    expect(vacationSummaryFor(e, woche1, wh).days).toBe(2);
    const closed: OverrideMap = { "2026-09-12": { date: "2026-09-12", closed: true } };
    expect(vacationSummaryFor(e, woche1, wh, closed).days).toBe(1);
  });

  it("18. Không có phép thì không hiện dòng Urlaub", () => {
    expect(vacationSummaryFor(emp([]), datesOfMonth(2026, 9), wh)).toEqual({ days: 0, minutes: 0 });
  });
});
