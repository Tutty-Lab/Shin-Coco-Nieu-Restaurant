// ============================================================================
// Tab „Nghỉ phép" (Urlaub). Jedes JAHR ist eine eigene Seite: oben ‹ 2026 ›
// blättern, darunter eine Zeile je Mitarbeiter des gewählten Ladens mit den
// übrigen Tagen und den Urlaubszeiträumen dieses Jahres (Liste scrollt).
//
// Tippen öffnet das Blatt: der Chủ quán trägt den Jahresanspruch selbst ein
// (je Jahr eigener Wert; leer = gesetzliches Minimum) und fügt Zeiträume hinzu.
// Änderungen gelten sofort:
// - ein neuer Zeitraum entfernt schon geplante Dienste dieser Person darin,
// - Zeiträume gehen an dieselbe Person in den anderen Läden (personKey) –
//   wer Urlaub hat, arbeitet nirgends. Der Anspruch bleibt je Laden/Vertrag.
// ============================================================================

import { useMemo, useState } from "react";
import type { Employee, VacationRange } from "../types";
import type { UseScheduleReturn } from "../hooks/useSchedule";
import type { OverrideMap } from "../lib/workHours";
import {
  enteredVacationDays,
  legalMinVacationDays,
  vacationDaysTaken,
  vacationEntitlement,
} from "../lib/vacation";
import { employmentShortVi } from "../lib/employment";
import { FIRST_SCHEDULE_YEAR, LAST_SCHEDULE_YEAR, clampScheduleYear } from "../lib/years";

const inputClass =
  "rounded-lg border border-slate-300 bg-white px-3 py-2 text-base sm:text-sm focus:border-slate-500 focus:outline-none focus:ring-1 focus:ring-slate-500";

/** iPhone: ein leeres Datumsfeld hat sonst keine Höhe und ragt bei schmaler Breite heraus. */
const dateClass = "block w-full min-w-0 min-h-[2.75rem] appearance-none";

const ISO = /^\d{4}-\d{2}-\d{2}$/;
const ddmmyyyy = (iso: string) => iso.split("-").reverse().join(".");
const num = (n: number) => String(n).replace(".", ",");

/** Zeiträume, die (auch nur teilweise) in dieses Jahr fallen, nach Datum. */
const rangesInYear = (emp: Employee, year: number) =>
  (emp.vacations ?? [])
    .filter((v) => v.start <= `${year}-12-31` && v.end >= `${year}-01-01`)
    .sort((a, b) => a.start.localeCompare(b.start));

/** „08.09.–13.09." bzw. „24.12." */
function shortRange(v: VacationRange): string {
  const dm = (iso: string) => `${iso.slice(8, 10)}.${iso.slice(5, 7)}.`;
  return v.start === v.end ? dm(v.start) : `${dm(v.start)}–${dm(v.end)}`;
}

export function VacationTab({
  store,
  allStores,
}: {
  store: UseScheduleReturn;
  allStores: readonly UseScheduleReturn[];
}) {
  const { schedule } = store;
  const [year, setYear] = useState(() => clampScheduleYear(schedule.year));
  const [offen, setOffen] = useState<string | null>(null);
  const locked = Boolean(schedule.lockedAt);
  const overrides: OverrideMap = useMemo(
    () => Object.fromEntries(schedule.dateOverrides.map((o) => [o.date, o])),
    [schedule.dateOverrides],
  );
  const bearbeitet = schedule.employees.find((e) => e.id === offen);

  /** Dieselbe Person in den anderen Läden (über personKey). */
  const partnersOf = (emp: Employee) =>
    emp.personKey
      ? allStores
          .filter((s) => s.storeId !== store.storeId)
          .flatMap((s) => s.schedule.employees.filter((e) => e.personKey === emp.personKey).map((e) => ({ s, e })))
      : [];

  /**
   * Neue Liste speichern. `added` = neuer bzw. geänderter Zeitraum (dort fallen
   * geplante Dienste weg), `touched` = alle betroffenen Zeiträume (alt und neu):
   * liegt einer im offenen Monat eines Ladens, passt dessen Plan nicht mehr und
   * der Hinweis „bấm Tạo lịch" erscheint.
   */
  const setVacations = (emp: Employee, next: VacationRange[], added: VacationRange | undefined, touched: VacationRange[]) => {
    const value = next.length > 0 ? [...next].sort((a, b) => a.start.localeCompare(b.start)) : undefined;
    const targets = [{ s: store, e: emp }, ...partnersOf(emp)];
    for (const { s, e } of targets) {
      s.updateEmployee(e.id, { vacations: value });
      if (added) s.dropShiftsInRange(e.id, added.start, added.end);
      const prefix = `${s.schedule.year}-${String(s.schedule.month).padStart(2, "0")}`;
      if (touched.some((r) => r.start <= `${prefix}-31` && r.end >= `${prefix}-01`)) s.markVacationsChanged();
    }
  };

  const pagerBtn =
    "h-9 w-9 rounded-lg border border-slate-200 text-lg leading-none text-slate-600 hover:bg-slate-50 disabled:opacity-30";

  return (
    <section className="rounded-lg bg-white border border-slate-200 p-4 sm:p-5 shadow-sm">
      {/* Mỗi năm một trang riêng. */}
      <div className="flex items-center gap-2">
        <h2 className="text-base font-semibold text-slate-900">Nghỉ phép</h2>
        <div className="ml-auto flex items-center gap-1" aria-label="Chọn năm">
          <button
            type="button"
            className={pagerBtn}
            aria-label="Năm trước"
            disabled={year <= FIRST_SCHEDULE_YEAR}
            onClick={() => setYear((y) => y - 1)}
          >
            ‹
          </button>
          <span className="w-14 text-center text-base font-semibold tabular-nums text-slate-900">{year}</span>
          <button
            type="button"
            className={pagerBtn}
            aria-label="Năm sau"
            disabled={year >= LAST_SCHEDULE_YEAR}
            onClick={() => setYear((y) => y + 1)}
          >
            ›
          </button>
        </div>
      </div>
      <p className="mt-1 mb-3 text-xs text-slate-500">
        Mỗi năm một danh sách riêng. Bấm vào một người để nhập tổng số ngày phép năm {year} và các đợt nghỉ.
      </p>
      {locked && (
        <p className="mb-3 rounded border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-900">
          Tháng đang mở đã khoá — không sửa được nghỉ phép.
        </p>
      )}
      {schedule.employees.length === 0 ? (
        <p className="text-sm text-slate-500">Chưa có nhân viên.</p>
      ) : (
        <ul className="max-h-[60dvh] space-y-2 overflow-y-auto overscroll-contain pr-1">
          {schedule.employees.map((emp) => (
            <li key={emp.id}>
              <VacationRow emp={emp} year={year} store={store} overrides={overrides} onOpen={() => setOffen(emp.id)} />
            </li>
          ))}
        </ul>
      )}
      {bearbeitet && (
        <VacationSheet
          key={`${bearbeitet.id}-${year}`}
          emp={bearbeitet}
          year={year}
          store={store}
          overrides={overrides}
          locked={locked}
          sharedWith={partnersOf(bearbeitet).map(({ s }) => s.storeConfig.shortName)}
          onChange={(next, added, touched) => setVacations(bearbeitet, next, added, touched)}
          onClose={() => setOffen(null)}
        />
      )}
    </section>
  );
}

/** Eine Zeile je Mitarbeiter: Name, Art, übrige Tage, Urlaub in diesem Jahr. */
function VacationRow({
  emp,
  year,
  store,
  overrides,
  onOpen,
}: {
  emp: Employee;
  year: number;
  store: UseScheduleReturn;
  overrides: OverrideMap;
  onOpen: () => void;
}) {
  const { workHours } = store.schedule;
  const entitled = vacationEntitlement(emp, year, workHours);
  const taken = vacationDaysTaken(emp, year, workHours, overrides);
  const rest = entitled - taken;
  const entered = enteredVacationDays(emp, year) != null;
  const periods = rangesInYear(emp, year);
  return (
    <button
      type="button"
      onClick={onOpen}
      className="w-full text-left rounded-lg border border-slate-200 p-3 flex items-center gap-3 hover:bg-slate-50 active:bg-slate-100 transition-colors"
    >
      <div className="flex-1 min-w-0">
        <div className="flex items-center gap-2">
          <span className="font-medium text-slate-900 truncate">{emp.name}</span>
          <span className="shrink-0 rounded bg-slate-100 text-slate-600 text-[11px] px-1.5 py-0.5">
            {employmentShortVi(emp.employmentType)}
          </span>
          <span
            className={`ml-auto shrink-0 rounded px-1.5 py-0.5 text-xs font-medium ${
              rest < 0 ? "bg-rose-50 text-rose-700" : "bg-emerald-50 text-emerald-800"
            }`}
          >
            còn {num(rest)}/{num(entitled)}
          </span>
        </div>
        <div className="mt-0.5 flex flex-wrap gap-x-2 gap-y-0.5 text-xs text-slate-500">
          {!entered && <span className="text-amber-700">chưa nhập số ngày phép (đang theo luật)</span>}
          {periods.length === 0 ? (
            <span className="text-slate-400">Chưa có đợt nghỉ</span>
          ) : (
            periods.map((v) => (
              <span key={`${v.start}-${v.end}`} className="rounded bg-emerald-50/70 px-1.5 py-0.5 text-emerald-900">
                {shortRange(v)}
              </span>
            ))
          )}
        </div>
      </div>
      <span className="text-slate-300 text-lg leading-none">›</span>
    </button>
  );
}

function VacationSheet({
  emp,
  year,
  store,
  overrides,
  locked,
  sharedWith,
  onChange,
  onClose,
}: {
  emp: Employee;
  year: number;
  store: UseScheduleReturn;
  overrides: OverrideMap;
  locked: boolean;
  sharedWith: string[];
  onChange: (next: VacationRange[], added: VacationRange | undefined, touched: VacationRange[]) => void;
  onClose: () => void;
}) {
  const { workHours } = store.schedule;
  const legalMin = legalMinVacationDays(emp, workHours);
  const entered = enteredVacationDays(emp, year);
  const entitled = vacationEntitlement(emp, year, workHours);
  const taken = vacationDaysTaken(emp, year, workHours, overrides);
  const rest = entitled - taken;
  const list = emp.vacations ?? [];
  const thisYear = rangesInYear(emp, year);
  const first = `${year}-01-01`;
  const last = `${year}-12-31`;

  const [days, setDays] = useState(entered != null ? num(entered) : "");
  const [start, setStart] = useState("");
  const [end, setEnd] = useState("");
  const [note, setNote] = useState("");
  /** Đợt đang sửa (null = đang thêm đợt mới). */
  const [editing, setEditing] = useState<VacationRange | null>(null);

  /** Tổng số ngày phép DIESES Jahres; leer = Eintrag entfernen (gesetzliches Minimum). */
  const saveDays = () => {
    const n = Number(days.trim().replace(",", "."));
    const value = days.trim() === "" || !(n >= 0) ? undefined : Math.round(n * 2) / 2;
    if (value !== entered) {
      const byYear = { ...(emp.vacationDaysByYear ?? {}) };
      if (value == null) delete byYear[String(year)];
      else byYear[String(year)] = value;
      store.updateEmployee(emp.id, { vacationDaysByYear: Object.keys(byYear).length > 0 ? byYear : undefined });
    }
    setDays(value != null ? num(value) : "");
  };

  const canAdd = ISO.test(start) && ISO.test(end) && end >= start && start >= first && end <= last && !locked;
  const resetForm = () => {
    setStart("");
    setEnd("");
    setNote("");
    setEditing(null);
  };
  const add = () => {
    if (!canAdd) return;
    const range: VacationRange = { start, end, ...(note.trim() ? { note: note.trim() } : {}) };
    if (editing) {
      onChange([...list.filter((x) => x !== editing), range], range, [editing, range]);
    } else {
      onChange([...list, range], range, [range]);
    }
    resetForm();
  };
  const startEdit = (v: VacationRange) => {
    setEditing(v);
    setStart(v.start);
    setEnd(v.end);
    setNote(v.note ?? "");
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/40 p-0 sm:p-4"
      onClick={() => {
        saveDays();
        onClose();
      }}
    >
      <div
        className="flex w-full sm:max-w-md max-h-[94dvh] flex-col rounded-t-2xl sm:rounded-lg bg-white shadow-xl border border-slate-200"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-slate-200 px-4 py-3">
          <h3 className="font-semibold text-slate-900">
            Nghỉ phép {year} · {emp.name}
          </h3>
          <button
            onClick={() => {
              saveDays();
              onClose();
            }}
            aria-label="Đóng"
            className="-mr-2 h-10 w-10 rounded-full text-xl leading-none text-slate-400 hover:bg-slate-100 hover:text-slate-600"
          >
            ✕
          </button>
        </div>

        <div className="flex-1 overflow-y-auto overscroll-contain px-4 py-4 space-y-4">
          {sharedWith.length > 0 && (
            <p className="text-xs text-sky-800">Cũng làm ở {sharedWith.join(", ")} — đợt nghỉ được chép sang quán kia.</p>
          )}

          <div>
            <label className="flex items-center gap-2 text-sm text-slate-700">
              <span className="font-medium">Tổng số ngày phép năm {year}</span>
              <input
                inputMode="decimal"
                className={`${inputClass} ml-auto w-20 text-right`}
                placeholder={String(legalMin)}
                value={days}
                disabled={locked}
                onChange={(e) => setDays(e.target.value)}
                onBlur={saveDays}
                onKeyDown={(e) => e.key === "Enter" && saveDays()}
              />
            </label>
            <p className="mt-1 text-xs text-slate-400">
              {entered == null
                ? `Chưa nhập — đang dùng mức tối thiểu theo luật (${legalMin} ngày). Nhập số trong hợp đồng.`
                : `Luật tối thiểu: ${legalMin} ngày.`}
            </p>
          </div>

          <div className="grid grid-cols-3 gap-2 text-center">
            {(
              [
                ["Được", entitled, "text-slate-900"],
                ["Đã dùng", taken, "text-slate-900"],
                ["Còn", rest, rest < 0 ? "text-rose-600" : "text-emerald-700"],
              ] as const
            ).map(([label, value, cls]) => (
              <div key={label} className="rounded-lg bg-slate-50 py-2">
                <div className={`text-lg font-semibold tabular-nums ${cls}`}>{num(value)}</div>
                <div className="text-[11px] text-slate-500">{label}</div>
              </div>
            ))}
          </div>

          <div>
            <h4 className="mb-1 text-xs font-semibold uppercase tracking-wide text-slate-500">Các đợt nghỉ {year}</h4>
            {thisYear.length === 0 ? (
              <p className="text-sm text-slate-400">Chưa có đợt nghỉ.</p>
            ) : (
              <ul className="max-h-48 space-y-1 overflow-y-auto overscroll-contain">
                {thisYear.map((v) => (
                  <li
                    key={`${v.start}-${v.end}`}
                    className={`flex items-center gap-2 rounded px-2 py-1.5 text-sm text-slate-700 ${
                      editing === v ? "bg-amber-50 ring-1 ring-amber-300" : "bg-emerald-50/60"
                    }`}
                  >
                    <span className="font-medium">
                      {ddmmyyyy(v.start)}
                      {v.end !== v.start ? ` – ${ddmmyyyy(v.end)}` : ""}
                    </span>
                    {v.note && <span className="truncate text-xs text-slate-500">{v.note}</span>}
                    {!locked && (
                      <span className="ml-auto flex shrink-0 gap-3">
                        <button type="button" onClick={() => startEdit(v)} className="text-xs text-slate-600 underline">
                          sửa
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            if (editing === v) resetForm();
                            onChange(list.filter((x) => x !== v), undefined, [v]);
                          }}
                          className="text-xs text-rose-600 underline"
                        >
                          xoá
                        </button>
                      </span>
                    )}
                  </li>
                ))}
              </ul>
            )}
          </div>

          {!locked && (
            <div
              className={`space-y-2 rounded-lg border border-dashed p-2 ${editing ? "border-amber-400 bg-amber-50/40" : "border-slate-300"}`}
            >
              {editing && (
                <div className="flex items-center text-xs font-medium text-amber-800">
                  Đang sửa đợt {shortRange(editing)}
                  <button type="button" onClick={resetForm} className="ml-auto text-slate-500 underline">
                    huỷ sửa
                  </button>
                </div>
              )}
              <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-2">
                <input
                  type="date"
                  aria-label="Nghỉ từ ngày"
                  className={`${inputClass} ${dateClass}`}
                  value={start}
                  min={first}
                  max={last}
                  onChange={(e) => {
                    setStart(e.target.value);
                    if (!end || end < e.target.value) setEnd(e.target.value);
                  }}
                />
                <span className="text-slate-400">–</span>
                <input
                  type="date"
                  aria-label="Nghỉ đến ngày"
                  className={`${inputClass} ${dateClass}`}
                  value={end}
                  min={start || first}
                  max={last}
                  onChange={(e) => setEnd(e.target.value)}
                />
              </div>
              <div className="flex gap-2">
                <input
                  className={`${inputClass} min-w-0 flex-1`}
                  placeholder="Ghi chú (tuỳ chọn)"
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                />
                <button
                  type="button"
                  onClick={add}
                  disabled={!canAdd}
                  className="shrink-0 rounded-lg bg-slate-900 px-4 py-2 text-sm font-medium text-white disabled:opacity-40"
                >
                  {editing ? "Lưu đợt" : "+ Thêm đợt"}
                </button>
              </div>
            </div>
          )}

          <p className="text-xs text-slate-400">
            Ngày phép không xếp ca và được tính giờ vào định mức. Chỉ trừ phép vào ngày người này lẽ ra đi làm (không
            tính ngày lễ, ngày nghỉ cố định, ngày quán đóng cửa).
          </p>
        </div>

        <div className="border-t border-slate-200 px-4 py-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
          <button
            onClick={() => {
              saveDays();
              onClose();
            }}
            className="w-full rounded-lg bg-slate-900 px-6 py-2.5 text-sm font-semibold text-white hover:bg-slate-700"
          >
            Xong
          </button>
        </div>
      </div>
    </div>
  );
}
