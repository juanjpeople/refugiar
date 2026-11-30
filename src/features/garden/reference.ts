import { findCrop } from "./crops";
import type { Bed, Care, GardenRow, Lot, Rectangle } from "./domain";
export const planner = "https://www.argentina.gob.ar/sites/default/files/planifica_tu_huerta.pdf";
const walnut = "https://hort.extension.wisc.edu/articles/black-walnut-toxicity/";

export function neighbours(a: Rectangle, b: Rectangle) {
  const horizontal =
    (a.x + a.width === b.x || b.x + b.width === a.x) &&
    Math.max(a.y, b.y) < Math.min(a.y + a.length, b.y + b.length);
  const vertical =
    (a.y + a.length === b.y || b.y + b.length === a.y) &&
    Math.max(a.x, b.x) < Math.min(a.x + a.width, b.x + b.width);
  return horizontal || vertical;
}
function speciesKey(name: string) {
  const species = name.trim().toLowerCase();
  return species === "black walnut" ? "nogal negro" : (findCrop(species)?.id ?? species);
}
/** Asociación entre dos especies según la guía de cultivos (o el caso del nogal negro). */
export function pairing(left: string, right: string) {
  const a = findCrop(left);
  const b = findCrop(right);
  if (a && b && (a.companions.includes(b.id) || b.companions.includes(a.id)))
    return { label: "garden.goodPair", source: planner } as const;
  if (a && b && (a.avoid.includes(b.id) || b.avoid.includes(a.id)))
    return { label: "garden.badPair", source: planner } as const;
  const pair = [speciesKey(left), speciesKey(right)].sort().join("/");
  if (["nogal negro/tomato", "nogal negro/pepper"].includes(pair))
    return { label: "garden.badPair", source: walnut } as const;
  return { label: "garden.unknownPair", source: undefined } as const;
}
export function seedLife(species: string) {
  return findCrop(species)?.seedYears;
}
export function season(date: string) {
  const month = Number(date.slice(5, 7));
  return month >= 3 && month < 6
    ? "autumn"
    : month >= 6 && month < 9
      ? "winter"
      : month >= 9 && month < 12
        ? "spring"
        : "summer";
}

export function relevantLotHistory(
  rows: GardenRow[],
  bed: GardenRow<Bed> | undefined,
  lot: GardenRow<Lot> | undefined,
): GardenRow<Care>[] {
  return rows
    .filter((r): r is GardenRow<Care> => r.kind === "care")
    .filter((e) => {
      if (!lot) return bed ? e.parent === bed.id : false;
      if (e.parent === lot.id) return true;
      if (!bed || e.parent !== bed.id) return false;
      if (e.affectedLots?.includes(lot.id)) return true;
      return e.action !== "apply" && e.date >= lot.date && (!lot.finishedOn || e.date <= lot.finishedOn);
    })
    .sort((a, b) => b.date.localeCompare(a.date) || b.createdAt - a.createdAt);
}
