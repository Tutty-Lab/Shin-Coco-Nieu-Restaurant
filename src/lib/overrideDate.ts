/** A month-scoped form must never save a stale date from another month. */
export function overrideDateInMonth(date: string, dates: readonly string[]): boolean {
  return dates.includes(date);
}

export function overrideDateAfterMonthChange(date: string, dates: readonly string[]): string {
  if (!date || dates.includes(date)) return date || dates[0] || "";
  const day = Number(date.slice(8, 10));
  return dates[Math.min(Math.max(day, 1), dates.length) - 1] || "";
}
