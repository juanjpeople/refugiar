"use client";

import { useLiveQuery } from "dexie-react-hooks";
import { useMemo } from "react";
import { create } from "zustand";
import { persist } from "zustand/middleware";
import { harvestDate } from "@/features/garden/domain";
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
  const rows = useLiveQuery(() => (enabled ? db.garden.where("kind").anyOf("lot", "bed").toArray() : []), [enabled]);
  return useMemo(() => {
    if (!rows) return [];
    const places = new Map(rows.flatMap((r) => (r.kind === "bed" ? [[r.id, r.name] as const] : [])));
    const out: Occurrence[] = [];
    const push = (key: string, date: string | undefined, title: string, lotId: string) => {
      if (!date) return;
      const start = localDay(date);
      if (start < from || start >= to) return;
      out.push({ key, start, end: start, allDay: true, title, color: "green", icon: "carrot", participantIds: [], event: null, href: `/huerta?id=${encodeURIComponent(lotId)}` });
    };
    for (const lot of rows) {
      if (lot.kind !== "lot") continue;
      const name = [lot.species, places.get(lot.parent)].filter(Boolean).join(" · ");
      push(`garden:sow:${lot.id}`, lot.date, t("calendar.garden.sow", { name }), lot.id);
      push(`garden:transplant:${lot.id}`, lot.transplant, t("calendar.garden.transplant", { name }), lot.id);
      if (lot.stage !== "finished") push(`garden:harvest:${lot.id}`, harvestDate(lot.date, lot.days), t("calendar.garden.harvest", { name }), lot.id);
    }
    return out;
  }, [rows, from, to, t]);
}
