import type { Employee, Schedule } from "../types";
import { isEmployedOn } from "./availability";

export function employmentPeriodError(start: string, end: string): string | null {
  for (const date of [start, end]) {
    if (!date) continue;
    const parsed = new Date(`${date}T00:00:00Z`);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || !Number.isFinite(parsed.getTime()) || parsed.toISOString().slice(0, 10) !== date) {
      return "Ngày không hợp lệ. Vui lòng chọn lại ngày.";
    }
  }
  return start && end && start > end ? "Ngày nghỉ việc phải bằng hoặc sau ngày vào làm." : null;
}

/** Apply employment dates to the open month; archived months stay intact. */
export function updateEmployeeInSchedule(schedule: Schedule, id: string, patch: Partial<Employee>): Schedule {
  if (schedule.lockedAt) return schedule;
  const before = schedule.employees.find((employee) => employee.id === id);
  if (!before) return schedule;
  const employee = { ...before, ...patch };
  if (employmentPeriodError(employee.startDate ?? "", employee.endDate ?? "")) return schedule;
  const periodChanged = before.startDate !== employee.startDate || before.endDate !== employee.endDate;
  return {
    ...schedule,
    employees: schedule.employees.map((item) => item.id === id ? employee : item),
    shifts: periodChanged
      ? schedule.shifts.filter((shift) => shift.employeeId !== id || isEmployedOn(employee, shift.date))
      : schedule.shifts,
    underQuotaAccepted: periodChanged ? undefined : schedule.underQuotaAccepted,
  };
}
