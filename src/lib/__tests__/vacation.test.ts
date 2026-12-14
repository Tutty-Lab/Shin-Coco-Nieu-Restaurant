import { describe, expect, it } from "vitest";
import type { Employee } from "../../types";
import { makeEmployee } from "../sampleData";
import { DEFAULT_WORK_HOURS } from "../workHours";
import { STORES, initialScheduleFor } from "../stores";
import { generateSchedule } from "../scheduler";
import { datesOfMonth } from "../demand";
import { resolveDay } from "../workHours";
import { publicHolidays } from "../holidays";
import { contractMinutesFor, monthlyTargetMinutesFor } from "../contract";
import {
  legalMinVacationDays,
  vacationCreditMinutes,
  vacationDaysTaken,
  vacationEntitlement,
  workDaysPerWeek,
} from "../vacation";
import { mayWorkOn } from "../availability";

const wh = DEFAULT_WORK_HOURS;
const emp = (patch: Partial<Employee> = {}): Employee => ({ ...makeEmployee("e1", "Test", "VOLLZEIT", 169), ...patch });
const openDatesOf = (year: number, month: number) => {
  const holidays = publicHolidays(year);
  return datesOfMonth(year, month).filter((d) => !resolveDay(wh, d, holidays).closed);
};

describe("Urlaubsanspruch (§ 3, § 5 BUrlG)", () => {
  it("24 Tage bei 6 Tagen/Woche, 20 bei 5 Tagen", () => {
    expect(workDaysPerWeek(emp(), wh)).toBe(6);
    expect(legalMinVacationDays(emp(), wh)).toBe(24);
    expect(legalMinVacationDays(emp({ maxDaysPerWeek: 5 }), wh)).toBe(20);
    expect(legalMinVacationDays(emp({ maxDaysPerWeek: 2 }), wh)).toBe(8);
  });

  it("eingetragener Wert gilt nur für sein Jahr", () => {
    const e = emp({ vacationDaysByYear: { "2026": 28, "2027": 30 }, startDate: "2026-07-01" });
    expect(vacationEntitlement(e, 2026, wh)).toBe(28);
    expect(vacationEntitlement(e, 2027, wh)).toBe(30);
    expect(vacationEntitlement(e, 2028, wh)).toBe(24);
  });

  it("anteilig 1/12 je vollem Monat bei Eintritt oder Austritt in der ersten Jahreshälfte", () => {
    expect(vacationEntitlement(emp({ startDate: "2026-07-01" }), 2026, wh)).toBe(12);
    expect(vacationEntitlement(emp({ startDate: "2026-07-15" }), 2026, wh)).toBe(10);
    expect(vacationEntitlement(emp({ endDate: "2026-03-31" }), 2026, wh)).toBe(6);
    expect(vacationEntitlement(emp({ endDate: "2026-09-30" }), 2026, wh)).toBe(24);
  });
});

describe("Urlaubstage zählen", () => {
  it("Feiertage, Ruhetag Montag und feste freie Tage zählen nicht", () => {
    // 21.–27.12.2026: Mo zu, 25./26. Feiertag → Di, Mi, Do, So = 4 Tage.
    const e = emp({ vacations: [{ start: "2026-12-21", end: "2026-12-27" }] });
    expect(vacationDaysTaken(e, 2026, wh)).toBe(4);
    const ohneSonntag = { ...e, availableWeekdays: ["tuesday", "wednesday", "thursday", "friday", "saturday"] as Employee["availableWeekdays"] };
    expect(vacationDaysTaken(ohneSonntag, 2026, wh)).toBe(3);
  });

  it("Schließtag des Ladens zählt nicht", () => {
    const e = emp({ vacations: [{ start: "2026-09-22", end: "2026-09-24" }] });
    expect(vacationDaysTaken(e, 2026, wh)).toBe(3);
    expect(vacationDaysTaken(e, 2026, wh, { "2026-09-24": { date: "2026-09-24", closed: true } })).toBe(2);
  });

  it("an Urlaubstagen darf niemand eingeplant werden", () => {
    const e = emp({ vacations: [{ start: "2026-09-22", end: "2026-09-24" }] });
    expect(mayWorkOn(e, "2026-09-21")).toBe(true);
    expect(mayWorkOn(e, "2026-09-23")).toBe(false);
  });
});

describe("Gutschrift aufs Monats-Soll (§ 11)", () => {
  it("eine volle Urlaubswoche = eine Durchschnittswoche weniger Soll", () => {
    const open = openDatesOf(2026, 9);
    const e = emp({ vacations: [{ start: "2026-09-08", end: "2026-09-13" }] });
    const week = Math.round((169 * 60 * 12) / 52 / 30) * 30; // 169 h/Monat ≈ 39 h/Woche
    expect(vacationCreditMinutes(e, open, wh)).toBe(week);
    expect(monthlyTargetMinutesFor(e, open, wh)).toBe(contractMinutesFor(e, open, wh) - week);
  });

  it("Tạo lịch: kein Dienst im Urlaub, Soll trotzdem erreicht", () => {
    const store = STORES.find((s) => s.id === "shin")!;
    const s = initialScheduleFor(store);
    const target = s.employees[1];
    const employees = s.employees.map((e) =>
      e.id === target.id ? { ...e, vacations: [{ start: "2026-09-08", end: "2026-09-13" }] } : e,
    );
    const shifts = generateSchedule({
      year: 2026, month: 9, workHours: s.workHours, employees,
      rules: store.staffingRules, weights: store.dayWeights, storeTag: store.id,
    });
    const own = shifts.filter((x) => x.employeeId === target.id);
    expect(own.filter((x) => x.date >= "2026-09-08" && x.date <= "2026-09-13")).toEqual([]);
    const soll = monthlyTargetMinutesFor(employees[1], openDatesOf(2026, 9), s.workHours);
    const paid = own.reduce((sum, x) => sum + x.paidMinutes, 0);
    expect(Math.abs(paid - soll)).toBeLessThanOrEqual(30);
  });
});
