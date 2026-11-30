"use client";
/**
 * Panell lateral de la vista diària (ordinador): totes les tasques del dia en una llista
 * clara, amb casella, hora, categoria i subtasques. Pendents a dalt, fetes a baix.
 */
import { useMemo } from "react";
import { ListChecks, Repeat } from "lucide-react";
import type { CalendarItem } from "@/lib/types";
import { useStore } from "@/lib/data/store";
import { fmtTime, relativeDayLabel } from "@/lib/time/dates";
import { toggleComplete } from "@/lib/ui/actions";
import { TaskCheck } from "../ui/primitives";
import { QuickAdd } from "../tasks/TasksScreen";
import { openItem } from "./TimeGrid";
import { cn } from "@/lib/cn";

export function DayTasksPanel({ day, items }: { day: string; items: CalendarItem[] }) {
  const { dataset, subtasksByTask } = useStore();
  const tasks = useMemo(() => items.filter((i) => i.kind === "task"), [items]);
  const byTime = (a: CalendarItem, b: CalendarItem) => (a.allDay === b.allDay ? a.start.getTime() - b.start.getTime() || a.title.localeCompare(b.title) : a.allDay ? 1 : -1);
  const pending = tasks.filter((t) => !t.completed).sort(byTime);
  const done = tasks.filter((t) => t.completed).sort(byTime);

  return (
    <aside className="flex w-[300px] shrink-0 flex-col border-l border-separator bg-surface-2/40 lg:w-[340px]" aria-label="Tasques del dia">
      <div className="flex items-baseline justify-between px-4 pt-3 pb-1">
        <h2 className="text-[15px] font-semibold">Tasques · {relativeDayLabel(day)}</h2>
        <span className="tabular text-[12px] text-text-3">
          {done.length}/{tasks.length}
        </span>
      </div>
      {tasks.length > 0 && (
        <div className="mx-4 mb-2 h-1 overflow-hidden rounded-full bg-fill">
          <div className="h-full rounded-full bg-success transition-[width] duration-500" style={{ width: `${(done.length / tasks.length) * 100}%` }} />
        </div>
      )}
      <div className="px-3">
        <QuickAdd date={day} placeholder="Afegeix una tasca" />
      </div>
      <div className="scroll-thin mt-2 min-h-0 flex-1 overflow-y-auto px-3 pb-4">
        {!tasks.length && <p className="px-1 py-6 text-center text-[13px] text-text-3">Cap tasca aquest dia.</p>}
        {pending.length > 0 && (
          <ul className="space-y-1">
            {pending.map((t) => (
              <TaskLine key={t.key} item={t} sub={subCount(t, subtasksByTask)} desc={dataset.tasks.find((x) => x.id === t.sourceId)?.description ?? null} />
            ))}
          </ul>
        )}
        {done.length > 0 && (
          <>
            <h3 className="mt-4 mb-1 px-1 text-[11.5px] font-semibold tracking-wide text-text-3 uppercase">Fetes · {done.length}</h3>
            <ul className="space-y-1">
              {done.map((t) => (
                <TaskLine key={t.key} item={t} sub={subCount(t, subtasksByTask)} desc={null} />
              ))}
            </ul>
          </>
        )}
      </div>
    </aside>
  );
}

function subCount(t: CalendarItem, subs: Map<string, { done: boolean; deleted_at: string | null }[]>) {
  const list = (subs.get(t.sourceId) ?? []).filter((s) => !s.deleted_at);
  return list.length ? { done: list.filter((s) => s.done).length, total: list.length } : null;
}

function TaskLine({ item, sub, desc }: { item: CalendarItem; sub: { done: number; total: number } | null; desc: string | null }) {
  return (
    <li
      role="button"
      tabIndex={0}
      onClick={() => openItem(item)}
      onKeyDown={(e) => e.key === "Enter" && openItem(item)}
      className={cn("flex cursor-pointer items-start gap-2.5 rounded-lg bg-surface px-3 py-2 shadow-[inset_3px_0_0_var(--c)] transition-colors hover:bg-fill/60", item.completed && "item-completed")}
      style={{ ["--c" as string]: item.color }}
    >
      <span className="pt-[1px]">
        <TaskCheck checked={item.completed} color={item.color} size={18} label={`${item.completed ? "Desmarcar" : "Completar"} ${item.title}`} onChange={() => void toggleComplete(item)} />
      </span>
      <div className="min-w-0 flex-1">
        <div className="item-title text-[14px] leading-snug">{item.title}</div>
        <div className="mt-0.5 flex flex-wrap items-center gap-x-2 text-[12px] text-text-2">
          <span className="tabular">{item.allDay ? "Sense hora" : fmtTime(item.start)}</span>
          {sub && (
            <span className="tabular flex items-center gap-0.5">
              <ListChecks className="size-3" /> {sub.done}/{sub.total}
            </span>
          )}
          {item.recurring && <Repeat className="size-3" aria-label="Recurrent" />}
        </div>
        {desc && <p className="mt-0.5 line-clamp-2 text-[12px] text-text-3">{desc}</p>}
      </div>
    </li>
  );
}
