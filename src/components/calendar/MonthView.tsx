"use client";
import { memo, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { ListChecks, X } from "lucide-react";
import type { CalendarItem } from "@/lib/types";
import { addDays, dayKey, fmtTime, parseDayKey, startOfMonth, startOfWeek, weekdayLabels } from "@/lib/time/dates";
import { itemsByDay } from "@/lib/recurrence/occurrences";
import { useItems } from "@/lib/data/store";
import { openQuickCreate, setDate, setView, useUI } from "@/lib/ui/state";
import { useIsDesktop, useTodayKey } from "@/lib/ui/hooks";
import { dragHandle } from "@/lib/ui/drag";
import { moveWithScope } from "@/lib/ui/actions";
import { cn } from "@/lib/cn";
import { eventStyle } from "./itemStyle";
import { openItem } from "./TimeGrid";
import { DayList } from "./DayList";
import { itemRank } from "./layout";
import { capitalize, fmt } from "@/lib/time/dates";

const CHIP_H = 21; // alçada d'una tira (19 px) + separació
const CELL_HEAD = 30; // fila del número del dia + marges

/** Ordre dins d'una cel·la: esdeveniments, tasques pendents, tasques fetes; i dins de cada grup, tot el dia primer i per hora */
function sortCell(items: CalendarItem[]) {
  return items.slice().sort((a, b) => itemRank(a) - itemRank(b) || (a.allDay === b.allDay ? a.start.getTime() - b.start.getTime() : a.allDay ? -1 : 1) || a.title.localeCompare(b.title));
}

export function monthGrid(date: string, weekStart: number): string[] {
  const d = parseDayKey(date);
  const first = startOfMonth(d);
  const start = startOfWeek(first, weekStart);
  const last = new Date(d.getFullYear(), d.getMonth() + 1, 0);
  const days: string[] = [];
  let cur = start;
  while (cur <= last || days.length % 7 !== 0) {
    days.push(dayKey(cur));
    cur = addDays(cur, 1);
  }
  return days;
}

export function MonthView({ date }: { date: string }) {
  const weekStart = useUI((s) => s.prefs.weekStart);
  const showCompleted = useUI((s) => s.prefs.showCompleted);
  const desktop = useIsDesktop();
  const days = useMemo(() => monthGrid(date, weekStart), [date, weekStart]);
  const all = useItems(days[0], days[days.length - 1]);
  const items = useMemo(() => (showCompleted ? all : all.filter((i) => !i.completed)), [all, showCompleted]);
  const byDay = useMemo(() => {
    const m = itemsByDay(items, days[0], days[days.length - 1]);
    m.forEach((list, k) => m.set(k, sortCell(list)));
    return m;
  }, [items, days]);
  const month = parseDayKey(date).getMonth();
  const today = useTodayKey();
  const weeks = days.length / 7;
  const labels = weekdayLabels(weekStart, desktop ? "short" : "narrow");

  // Quantes tires hi caben a cada cel·la segons l'alçada real de la pantalla
  const gridRef = useRef<HTMLDivElement>(null);
  const [capacity, setCapacity] = useState(4);
  useLayoutEffect(() => {
    const el = gridRef.current;
    if (!el || !desktop) return;
    const measure = () => setCapacity(Math.max(1, Math.floor((el.clientHeight / weeks - CELL_HEAD) / CHIP_H)));
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, [desktop, weeks]);
  const [expanded, setExpanded] = useState<{ day: string; rect: DOMRect } | null>(null);

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="grid shrink-0 grid-cols-7 border-b border-separator">
        {labels.map((l, i) => (
          <div key={i} className={cn("py-1.5 text-[12px] font-medium text-text-3", desktop ? "pr-2 text-right" : "text-center")}>
            {l}
          </div>
        ))}
      </div>
      <div ref={gridRef} className={cn("grid grid-cols-7", desktop ? "min-h-0 flex-1" : "shrink-0")} style={{ gridTemplateRows: `repeat(${weeks}, minmax(0, 1fr))` }}>
        {days.map((d, i) => (
          <MonthCell
            key={d}
            day={d}
            items={byDay.get(d) ?? []}
            inMonth={parseDayKey(d).getMonth() === month}
            isToday={d === today}
            selected={!desktop && d === date}
            desktop={desktop}
            firstCol={i % 7 === 0}
            capacity={capacity}
            onMore={setExpanded}
          />
        ))}
      </div>
      {expanded && <DayPopover day={expanded.day} rect={expanded.rect} items={byDay.get(expanded.day) ?? []} onClose={() => setExpanded(null)} />}
      {!desktop && (
        <div className="min-h-0 flex-1 overflow-y-auto border-t border-separator">
          <DayList day={date} />
        </div>
      )}
    </div>
  );
}

const MonthCell = memo(function MonthCell({
  day,
  items,
  inMonth,
  isToday,
  selected,
  desktop,
  firstCol,
  capacity,
  onMore,
}: {
  day: string;
  items: CalendarItem[];
  inMonth: boolean;
  isToday: boolean;
  selected: boolean;
  desktop: boolean;
  firstCol: boolean;
  capacity: number;
  onMore: (v: { day: string; rect: DOMRect }) => void;
}) {
  const n = parseDayKey(day).getDate();
  if (!desktop) {
    const dots = items.slice(0, 4);
    return (
      <button
        data-drop="date"
        data-day={day}
        onClick={() => setDate(day)}
        onDoubleClick={() => {
          setDate(day);
          setView("day");
        }}
        aria-label={`${day}, ${items.length} elements`}
        aria-pressed={selected}
        className={cn("flex h-[52px] flex-col items-center gap-1 border-b border-separator pt-1.5", !inMonth && "opacity-35")}
      >
        <span
          className={cn(
            "tabular flex size-7 items-center justify-center rounded-full text-[16px]",
            selected && isToday && "bg-accent font-semibold text-white",
            selected && !isToday && "bg-text font-semibold text-inverse",
            !selected && isToday && "font-semibold text-accent",
          )}
        >
          {n}
        </span>
        <span className="flex h-1.5 gap-[3px]">
          {dots.map((it) => (
            <span key={it.key} className={cn("size-[5px] rounded-full", it.completed && "opacity-40")} style={{ background: it.color }} />
          ))}
        </span>
      </button>
    );
  }

  const shown = items.slice(0, items.length > capacity ? capacity - 1 : capacity);
  const more = items.length - shown.length;
  const tasks = items.filter((i) => i.kind === "task");
  const tasksDone = tasks.filter((t) => t.completed).length;
  return (
    <div
      data-drop="date"
      data-day={day}
      onClick={(e) => {
        if (e.target !== e.currentTarget) return;
        openQuickCreate({ day, anchor: { x: e.clientX, y: e.clientY } });
      }}
      className={cn("flex min-h-0 flex-col gap-[2px] overflow-hidden border-b border-separator p-1", !firstCol && "border-l", !inMonth && "bg-surface-2/60")}
    >
      <div className="mb-0.5 flex items-center gap-1">
        {tasks.length > 0 && (
          <span
            className={cn("tabular flex items-center gap-0.5 pl-0.5 text-[11px]", tasksDone === tasks.length ? "text-success" : "text-text-3")}
            title={`${tasksDone} de ${tasks.length} tasques fetes`}
          >
            <ListChecks className="size-3" />
            {tasksDone}/{tasks.length}
          </span>
        )}
      <button
        onClick={() => {
          setDate(day);
          setView("day");
        }}
        className={cn(
          "tabular ml-auto flex h-6 min-w-6 items-center justify-center rounded-full px-1.5 text-[13px] font-medium hover:bg-fill",
          isToday ? "bg-accent text-white hover:bg-accent" : inMonth ? "text-text" : "text-text-3",
        )}
      >
        {n === 1 ? parseDayKey(day).toLocaleDateString("ca", { day: "numeric", month: "short" }).replace(".", "") : n}
      </button>
      </div>
      {shown.map((it) => (
        <MonthChip key={it.key} item={it} />
      ))}
      {more > 0 && (
        <button
          onClick={(e) => onMore({ day, rect: (e.currentTarget.parentElement as HTMLElement).getBoundingClientRect() })}
          className="rounded px-1 text-left text-[11px] font-medium text-text-2 hover:bg-fill hover:text-text"
        >
          {more} més
        </button>
      )}
    </div>
  );
});

function MonthChip({ item }: { item: CalendarItem }) {
  const onPointerDown = (e: React.PointerEvent) =>
    dragHandle(e, () => ({ label: item.title, color: item.color, onDrop: (t) => void moveWithScope(item, t) }));
  // Tots els elements es mostren com una tira del color de la categoria.
  // Les tasques conserven el cercle (casella) per distingir-les dels esdeveniments.
  return (
    <div
      role="button"
      tabIndex={0}
      onPointerDown={onPointerDown}
      onClick={() => openItem(item)}
      onKeyDown={(e) => e.key === "Enter" && openItem(item)}
      className={cn("flex h-[19px] shrink-0 cursor-pointer items-center gap-1 rounded-[4px] pr-1 pl-1.5 text-[11.5px] font-semibold select-none hover:brightness-[0.97]", item.completed && "item-completed")}
      style={eventStyle(item.color)}
    >
      {item.kind === "task" && <span className="size-[7px] shrink-0 rounded-full border-[1.5px] border-current" />}
      <span className="item-title min-w-0 flex-1 truncate">{item.title}</span>
      {!item.allDay && <span className="tabular shrink-0 font-normal opacity-70">{fmtTime(item.start)}</span>}
    </div>
  );
}

/** Desplegable amb tots els elements d'un dia (en clicar "N més") */
function DayPopover({ day, rect, items, onClose }: { day: string; rect: DOMRect; items: CalendarItem[]; onClose: () => void }) {
  const ref = useRef<HTMLDivElement>(null);
  const [pos, setPos] = useState<{ left: number; top: number } | null>(null);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const w = el.offsetWidth;
    const h = el.offsetHeight;
    const m = 8;
    const left = Math.min(Math.max(m, rect.left + rect.width / 2 - w / 2), window.innerWidth - w - m);
    const top = Math.min(Math.max(m, rect.top - 4), window.innerHeight - h - m);
    setPos({ left, top });
  }, [rect]);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    const onDown = (e: PointerEvent) => !ref.current?.contains(e.target as Node) && onClose();
    window.addEventListener("keydown", onKey);
    window.addEventListener("pointerdown", onDown, true);
    return () => {
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("pointerdown", onDown, true);
    };
  }, [onClose]);
  const d = parseDayKey(day);
  return createPortal(
    <div
      ref={ref}
      role="dialog"
      aria-label={`Elements del ${day}`}
      className="anim-pop fixed z-50 flex max-h-[70vh] w-[min(300px,calc(100vw-16px))] flex-col rounded-xl border border-separator bg-elevated shadow-pop"
      style={pos ?? { left: -9999, top: -9999 }}
    >
      <div className="flex items-center gap-2 px-3 pt-2.5 pb-1.5">
        <div className="flex-1">
          <div className="text-[12px] font-medium text-text-3 uppercase">{capitalize(fmt(d, "EEEE"))}</div>
          <div className="text-[20px] leading-tight font-semibold">{d.getDate()}</div>
        </div>
        <button
          type="button"
          onClick={() => {
            setDate(day);
            setView("day");
            onClose();
          }}
          className="rounded-lg px-2 py-1 text-[13px] font-medium text-accent hover:bg-fill"
        >
          Obre el dia
        </button>
        <button type="button" aria-label="Tanca" onClick={onClose} className="rounded-full p-1 text-text-3 hover:bg-fill hover:text-text">
          <X className="size-4" />
        </button>
      </div>
      <div className="scroll-thin flex min-h-0 flex-col gap-[3px] overflow-y-auto px-2 pb-2">
        {items.map((it) => (
          <MonthChip key={it.key} item={it} />
        ))}
      </div>
    </div>,
    document.body,
  );
}
