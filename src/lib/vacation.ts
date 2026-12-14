// ============================================================================
// Urlaub (BUrlG) an EINER Stelle: Anspruch, welche Tage zählen, Stunden-Gutschrift.
//
// - Anspruch § 3: 24 Werktage bei 6 Arbeitstagen/Woche, sonst anteilig
//   24 × Tage/Woche ÷ 6 (5 Tage → 20). Gilt auch für Teilzeit und Minijob.
// - Eintritt/Austritt im Jahr § 5: 1/12 je vollem Monat; Bruchteile ab 0,5
//   werden aufgerundet. Wer in der zweiten Jahreshälfte geht, behält den vollen
//   Anspruch (Wartezeit erfüllt angenommen).
// - Abgezogen werden nur Tage, an denen die Person sonst arbeiten würde: Laden
//   offen, kein fester freier Tag, beschäftigt, kein gesetzlicher Feiertag – und
//   je Woche höchstens so viele Tage, wie sie normal arbeitet.
// - Gutschrift § 11: jeder solche Tag (auch ein Feiertag im Urlaub) zählt mit
//   dem Durchschnitt Wochenstunden ÷ Tage/Woche zum Monats-Soll.
// ============================================================================

import type { Employee } from "../types";
import type { WeekdayKey } from "./demand";
import { isEmployedOn, isOnVacation, worksOnWeekday } from "./availability";
import { weekStartOf } from "./weeks";
import { resolveDay, type OverrideMap, type WorkHoursConfig } from "./workHours";
import { publicHolidays } from "./holidays";

const WEEKDAYS: WeekdayKey[] = ["monday", "tuesday", "wednesday", "thursday", "friday", "saturday", "sunday"];
const SLOT = 30;

/** Normale Arbeitstage je Woche: offene Wochentage, feste freie Tage, „Số ngày làm / tuần". */
export function workDaysPerWeek(emp: Employee, workHours: WorkHoursConfig): number {
  const open = WEEKDAYS.filter((day) => !workHours.closedWeekdays?.[day]);
  const own = emp.availableWeekdays?.length ? open.filter((day) => emp.availableWeekdays!.includes(day)) : open;
  return Math.max(1, Math.min(6, emp.maxDaysPerWeek ?? 6, own.length));
}

/** Gesetzliches Minimum in Tagen (§ 3 BUrlG), auf ganze Tage gerundet. */
export function legalMinVacationDays(emp: Employee, workHours: WorkHoursConfig): number {
  return Math.round((24 * workDaysPerWeek(emp, workHours)) / 6);
}

/** Vom Chủ quán für dieses Jahr eingetragener Anspruch (undefined = nicht eingetragen). */
export function enteredVacationDays(emp: Employee, year: number): number | undefined {
  return emp.vacationDaysByYear?.[String(year)];
}

/**
 * Anspruch IN DIESEM JAHR. Eingetragen = genau dieser Wert (der Chủ quán kennt
 * den Vertrag). Sonst das gesetzliche Minimum, anteilig bei Eintritt/Austritt
 * im Jahr (§ 5 BUrlG).
 */
export function vacationEntitlement(emp: Employee, year: number, workHours: WorkHoursConfig): number {
  const entered = enteredVacationDays(emp, year);
  if (entered != null) return entered;
  const full = legalMinVacationDays(emp, workHours);
  const startsIn = emp.startDate?.startsWith(`${year}-`) ?? false;
  const endsIn = emp.endDate?.startsWith(`${year}-`) ?? false;
  if (!startsIn && !endsIn) return full;
  if (!startsIn && endsIn && emp.endDate! > `${year}-06-30`) return full;
  let months = 0;
  for (let m = 1; m <= 12; m++) {
    const first = `${year}-${String(m).padStart(2, "0")}-01`;
    const last = new Date(Date.UTC(year, m, 0)).toISOString().slice(0, 10);
    if (isEmployedOn(emp, first) && isEmployedOn(emp, last)) months++;
  }
  // Bruchteile ab einem halben Tag aufrunden (§ 5 Abs. 2).
  return Math.round((full * months) / 12);
}

/**
 * Die Urlaubstage, die wirklich zählen, aus einer Liste offener Tage: Person
 * hat Urlaub, ist beschäftigt, der Wochentag ist kein fester freier Tag – und je
 * Woche höchstens so viele, wie sie normal arbeitet.
 */
export function vacationWorkdays(emp: Employee, openDates: readonly string[], workHours: WorkHoursConfig): string[] {
  if (!emp.vacations?.length) return [];
  const perWeek = workDaysPerWeek(emp, workHours);
  const used = new Map<string, number>();
  const out: string[] = [];
  for (const date of [...openDates].sort()) {
    if (!isOnVacation(emp, date) || !isEmployedOn(emp, date) || !worksOnWeekday(emp, date)) continue;
    const week = weekStartOf(date);
    const n = used.get(week) ?? 0;
    if (n >= perWeek) continue;
    used.set(week, n + 1);
    out.push(date);
  }
  return out;
}

/** Durchschnittliche bezahlte Minuten je Arbeitstag (§ 11: Wochenstunden ÷ Tage/Woche). */
export function vacationDayMinutes(emp: Employee, workHours: WorkHoursConfig): number {
  const weekly = emp.weeklyHours != null ? emp.weeklyHours * 60 : (emp.targetMinutes * 12) / 52;
  return weekly / workDaysPerWeek(emp, workHours);
}

/** Gutschrift je ISO-Woche in Minuten (im 30-Minuten-Raster) für diesen Monat. */
export function vacationCreditByWeek(
  emp: Employee,
  openDates: readonly string[],
  workHours: WorkHoursConfig,
): Map<string, number> {
  const days = vacationWorkdays(emp, openDates, workHours);
  const perDay = vacationDayMinutes(emp, workHours);
  const count = new Map<string, number>();
  for (const date of days) count.set(weekStartOf(date), (count.get(weekStartOf(date)) ?? 0) + 1);
  return new Map([...count].map(([week, n]) => [week, Math.round((n * perDay) / SLOT) * SLOT] as const));
}

/** Gutschrift des Monats in Minuten (Summe der Wochen). */
export function vacationCreditMinutes(emp: Employee, openDates: readonly string[], workHours: WorkHoursConfig): number {
  return [...vacationCreditByWeek(emp, openDates, workHours).values()].reduce((sum, m) => sum + m, 0);
}

function datesOfYear(year: number): string[] {
  const out: string[] = [];
  for (let d = new Date(Date.UTC(year, 0, 1)); d.getUTCFullYear() === year; d.setUTCDate(d.getUTCDate() + 1)) {
    out.push(d.toISOString().slice(0, 10));
  }
  return out;
}

/** Genommene Urlaubstage im Jahr (gesetzliche Feiertage zählen nicht als Urlaubstag). */
export function vacationDaysTaken(
  emp: Employee,
  year: number,
  workHours: WorkHoursConfig,
  overrides: OverrideMap = {},
): number {
  if (!emp.vacations?.length) return 0;
  const holidays = publicHolidays(year);
  const open = datesOfYear(year).filter((date) => !resolveDay(workHours, date, holidays, overrides).closed);
  return vacationWorkdays(emp, open, workHours).filter((date) => !holidays.has(date)).length;
}

/**
 * Urlaub auf einem Stundenzettel (Monat oder Woche): wie viele Tage gutgeschrieben
 * werden und wie viele Stunden das sind – für die Zeile „Urlaub" unter den
 * Gesamtstunden. Gezählt wird wie beim Monats-Soll (auch ein Feiertag im Urlaub
 * ist bezahlt), nur über die gezeigten Tage.
 */
export function vacationSummaryFor(
  emp: Employee,
  dates: readonly string[],
  workHours: WorkHoursConfig,
  overrides: OverrideMap = {},
): { days: number; minutes: number } {
  if (!emp.vacations?.length) return { days: 0, minutes: 0 };
  const open = dates.filter(
    (date) => !resolveDay(workHours, date, publicHolidays(Number(date.slice(0, 4))), overrides).closed,
  );
  return {
    days: vacationWorkdays(emp, open, workHours).length,
    minutes: vacationCreditMinutes(emp, open, workHours),
  };
}
