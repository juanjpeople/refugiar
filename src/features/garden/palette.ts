"use client";
import { useLiveQuery } from "dexie-react-hooks";
import { Sprout } from "lucide-react";
import { db } from "@/lib/db";
import type { FeatureSearch, SearchContext } from "@/lib/navigation/commands";

export function useGardenSearch({ router, visible }: SearchContext): FeatureSearch {
  const enabled = visible.has("garden");
  const rows = useLiveQuery(
    () => (enabled ? db.garden.where("kind").anyOf("bed", "lot").toArray() : []),
    [enabled],
  );
  const entries = (rows ?? [])
    .filter((r) => r.kind === "bed" || r.kind === "lot")
    .map((r) => ({
      id: "garden:" + r.id,
      group: "actions" as const,
      icon: Sprout,
      label: r.kind === "bed" ? r.name : [r.species, r.variety, r.date].filter(Boolean).join(" · "),
      run: () => router.push("/huerta?id=" + encodeURIComponent(r.id)),
    }));
  return {
    entries,
    recent: (routeId, id) =>
      routeId === "garden" ? entries.find((e) => e.id === "garden:" + id) : undefined,
  };
}
