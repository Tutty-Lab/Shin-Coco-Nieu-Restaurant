import type { Schedule } from "../types";
import { publicHolidays } from "./holidays";
import { resolveDay, type DateOverride } from "./workHours";

export function isClosedInSchedule(schedule: Schedule, date: string): boolean {
  const overrides = Object.fromEntries(schedule.dateOverrides.map(item => [item.date, item]));
  return resolveDay(schedule.workHours, date, publicHolidays(Number(date.slice(0, 4))), overrides).closed;
}

export function removeClosedDayShifts(schedule: Schedule): Schedule {
  if (schedule.lockedAt) return schedule;
  const shifts = schedule.shifts.filter(shift => !isClosedInSchedule(schedule, shift.date));
  return shifts.length === schedule.shifts.length ? schedule : { ...schedule, shifts, underQuotaAccepted: undefined };
}

export function saveDateOverride(schedule: Schedule, override: DateOverride): Schedule {
  if (schedule.lockedAt) return schedule;
  return removeClosedDayShifts({
    ...schedule,
    dateOverrides: [...schedule.dateOverrides.filter(item => item.date !== override.date), override]
      .sort((a, b) => a.date.localeCompare(b.date)),
    underQuotaAccepted: undefined,
  });
}

/** Repair stale persisted plans; changed printed plans must be issued again. */
export function reconcileClosedDayShifts(schedule: Schedule): Schedule {
  const repaired = removeClosedDayShifts({ ...schedule, lockedAt: undefined });
  if (repaired.shifts === schedule.shifts) return schedule;
  return { ...repaired, printedWeeks: [], underQuotaAccepted: undefined };
}
