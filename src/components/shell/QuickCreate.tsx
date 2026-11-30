"use client";
/**
 * "Què vols crear?" — Esdeveniment o Tasca.
 *  - Ordinador, en clicar el calendari: menú petit al costat del punt clicat.
 *  - Mòbil (botó +) o sense posició: full inferior amb dues opcions grans.
 * Respecta el context: el dia clicat i, si n'hi ha, l'hora o "tot el dia".
 */
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { usePathname } from "next/navigation";
import { CalendarPlus, ListPlus } from "lucide-react";
import { Sheet } from "../ui/Sheet";
import { openEditor, setQuickCreate, useUI, type QuickCreateCtx } from "@/lib/ui/state";
import { useIsDesktop, useTodayKey } from "@/lib/ui/hooks";
import { parseDayKey, minutesToTime, relativeDayLabel } from "@/lib/time/dates";

function createEvent(ctx: QuickCreateCtx, day: string) {
  if (ctx.allDay) return openEditor({ type: "event", mode: "create", initial: { all_day: true, startDay: day, endDay: day } });
  if (ctx.minutes != null) {
    const start = parseDayKey(day);
    start.setMinutes(ctx.minutes);
    return openEditor({ type: "event", mode: "create", initial: { all_day: false, start, end: null, startDay: day, endDay: day } });
  }
  openEditor({ type: "event", mode: "create", initial: { startDay: day, endDay: day } });
}

function createTask(ctx: QuickCreateCtx, day: string | null) {
  openEditor({
    type: "task",
    mode: "create",
    initial: day ? { scheduled_date: day, scheduled_time: ctx.minutes != null && !ctx.allDay ? minutesToTime(ctx.minutes) : null } : {},
  });
}

export function QuickCreate() {
  const ctx = useUI((s) => s.quickCreate);
  const date = useUI((s) => s.date);
  const path = usePathname();
  const today = useTodayKey();
  const desktop = useIsDesktop();
  if (!ctx) return null;

  const day = ctx.day ?? (path.startsWith("/calendar") ? date : today);
  const taskDay = ctx.day ?? (path.startsWith("/tasks") ? null : day);
  const close = () => setQuickCreate(false);

  if (desktop && ctx.anchor) return <QuickMenu ctx={ctx} day={day} onClose={close} />;

  return (
    <Sheet open size="sm" label="Crear" onClose={close}>
      <div className="grid grid-cols-2 gap-3 p-4 pb-[calc(env(safe-area-inset-bottom)+20px)]">
        <button
          onClick={() => createEvent(ctx, day)}
          className="flex flex-col items-center gap-2 rounded-2xl bg-surface p-5 text-[15px] font-medium transition-colors active:bg-fill dark:bg-surface-3"
          data-autofocus
        >
          <CalendarPlus className="size-7 text-accent" />
          Esdeveniment
        </button>
        <button onClick={() => createTask(ctx, taskDay)} className="flex flex-col items-center gap-2 rounded-2xl bg-surface p-5 text-[15px] font-medium transition-colors active:bg-fill dark:bg-surface-3">
          <ListPlus className="size-7 text-accent" />
          Tasca
        </button>
      </div>
    </Sheet>
  );
}

function QuickMenu({ ctx, day, onClose }: { ctx: QuickCreateCtx; day: string; onClose: () => void }) {
  const ref = useRef<HTMLDivElement>(null);
  const [pos, setPos] = useState<{ left: number; top: number } | null>(null);

  // Col·loca el menú al costat del clic sense sortir de la pantalla
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el || !ctx.anchor) return;
    const { width, height } = el.getBoundingClientRect();
    const m = 8;
    let left = ctx.anchor.x + 6;
    let top = ctx.anchor.y + 6;
    if (left + width > window.innerWidth - m) left = ctx.anchor.x - width - 6;
    if (top + height > window.innerHeight - m) top = window.innerHeight - height - m;
    setPos({ left: Math.max(m, left), top: Math.max(m, top) });
    el.querySelector<HTMLElement>("button")?.focus();
  }, [ctx.anchor]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
      if (e.key.toLowerCase() === "e") createEvent(ctx, day);
      if (e.key.toLowerCase() === "t") createTask(ctx, day);
    };
    const onDown = (e: PointerEvent) => {
      if (!ref.current?.contains(e.target as Node)) onClose();
    };
    window.addEventListener("keydown", onKey);
    window.addEventListener("pointerdown", onDown, true);
    return () => {
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("pointerdown", onDown, true);
    };
  }, [ctx, day, onClose]);

  const when = ctx.allDay ? `${relativeDayLabel(day)} · tot el dia` : ctx.minutes != null ? `${relativeDayLabel(day)} · ${minutesToTime(ctx.minutes)}` : relativeDayLabel(day);

  return createPortal(
    <div
      ref={ref}
      role="menu"
      aria-label="Crear"
      className="anim-pop fixed z-50 w-[220px] overflow-hidden rounded-xl border border-separator bg-elevated p-1 shadow-pop"
      style={pos ?? { left: -9999, top: -9999 }}
    >
      <p className="px-2.5 pt-1.5 pb-1 text-[11.5px] font-medium text-text-3">{when}</p>
      <MenuItem icon={<CalendarPlus className="size-4 text-accent" />} label="Nou esdeveniment" hint="E" onClick={() => createEvent(ctx, day)} />
      <MenuItem icon={<ListPlus className="size-4 text-accent" />} label="Nova tasca" hint="T" onClick={() => createTask(ctx, day)} />
    </div>,
    document.body,
  );
}

function MenuItem({ icon, label, hint, onClick }: { icon: React.ReactNode; label: string; hint: string; onClick: () => void }) {
  return (
    <button role="menuitem" type="button" onClick={onClick} className="flex h-9 w-full items-center gap-2.5 rounded-lg px-2.5 text-left text-[14px] outline-none hover:bg-fill focus-visible:bg-fill">
      {icon}
      <span className="flex-1">{label}</span>
      <kbd className="rounded border border-separator px-1 text-[10.5px] text-text-3">{hint}</kbd>
    </button>
  );
}
