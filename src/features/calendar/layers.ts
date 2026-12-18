"use client";

import { useLiveQuery } from "dexie-react-hooks";
import { useMemo } from "react";
import { create } from "zustand";
import { persist } from "zustand/middleware";
import { expectedHarvest, type GardenRow, type Routine } from "@/features/garden/domain";
import { dueDates } from "@/features/garden/schedule";
import { useI18n } from "@/i18n";
import { db } from "@/lib/db";
import { houseStorageKey } from "@/lib/demo";
import type { Occurrence } from "./domain";

export const calendarLayers = ["garden", "moon", "weather"] as const;
export type CalendarLayer = (typeof calendarLayers)[number];

/** Qué capas suma el Calendario. Es una preferencia de este dispositivo, no de la casa. */
export const useCalendarLayers = create<Record<CalendarLayer, boolean> & { toggle: (layer: CalendarLayer, on: boolean) => void }>()(
  persist(
    (set) => ({ garden: true, moon: true, weather: true, toggle: (layer, on) => set({ [layer]: on }) }),
    { name: houseStorageKey("refugiar-calendar-layers"), version: 1 },
  ),
);

function localDay(date: string) {
  const [y, m, d] = date.split("-").map(Number);
  return new Date(y, m - 1, d).getTime();
}

/**
 * Siembras, trasplantes y cosechas estimadas de la Huerta, de solo lectura. Salen de las fechas
 * de cada siembra: si se corrige la siembra, el calendario cambia solo.
 */
export function useGardenOccurrences(from: number, to: number, enabled: boolean): Occurrence[] {
  const { t } = useI18n();
  const rows = useLiveQuery(() => (enabled ? db.garden.toArray() : []), [enabled]);
  return useMemo(() => {
    if (!rows) return [];
    const places = new Map(rows.flatMap((r) => (r.kind === "bed" ? [[r.id, r.name] as const] : [])));
    const out: Occurrence[] = [];
    const push = (key: string, date: string | undefined, title: string, id: string) => {
      if (!date) return;
      const start = localDay(date);
      if (start < from || start >= to) return;
      out.push({ key, start, end: start, allDay: true, title, color: "green", icon: "carrot", participantIds: [], event: null, href: `/huerta?id=${encodeURIComponent(id)}` });
    };
    for (const lot of rows) {
      if (lot.kind !== "lot") continue;
      const name = [lot.species, places.get(lot.parent)].filter(Boolean).join(" · ");
      push(`garden:sow:${lot.id}`, lot.date, t("calendar.garden.sow", { name }), lot.id);
      push(`garden:transplant:${lot.id}`, lot.transplant, t("calendar.garden.transplant", { name }), lot.id);
      if (lot.stage !== "finished") push(`garden:harvest:${lot.id}`, expectedHarvest(lot), t("calendar.garden.harvest", { name }), lot.id);
    }
    // Lo que se repite (regar, fertilizar, sembrar otra tanda) en los próximos días del rango.
    const fromDay = isoDay(from);
    const toDay = isoDay(to);
    for (const routine of rows) {
      if (routine.kind !== "routine") continue;
      const target = rows.find((r) => r.id === routine.parent);
      const where = target?.kind === "bed" ? target.name : target?.kind === "lot" ? [target.species, places.get(target.parent)].filter(Boolean).join(" · ") : "";
      if (!where || (target?.kind === "lot" && target.stage === "finished")) continue;
      const task = routineTitle(routine, t);
      for (const date of dueDates(routine, rows, fromDay, toDay))
        push(`garden:routine:${routine.id}:${date}`, date, t("calendar.garden.task", { task, name: where }), routine.parent);
    }
    return out;
  }, [rows, from, to, t]);
}

function isoDay(time: number) {
  const date = new Date(time);
  return [date.getFullYear(), String(date.getMonth() + 1).padStart(2, "0"), String(date.getDate()).padStart(2, "0")].join("-");
}

/** "Regar", "Sembrar otra tanda · Rabanito" o el nombre propio de la rutina. */
export function routineTitle(routine: GardenRow<Routine>, t: ReturnType<typeof useI18n>["t"]) {
  if (routine.task === "other") return routine.label || t("garden.task.other");
  const task = t(`garden.task.${routine.task}`);
  return routine.task === "sow" && routine.species ? `${task} · ${routine.species}` : task;
}
