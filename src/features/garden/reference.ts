import type { Bed, Care, GardenRow, Lot, Rectangle } from "./domain";
export const planner = "https://www.argentina.gob.ar/sites/default/files/planifica_tu_huerta.pdf";
const cultivation = "https://www.argentina.gob.ar/sites/default/files/2023/08/script-tmp-huerta_organica.pdf";
export const springGuide = "https://www.argentina.gob.ar/node/347616";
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
  const aliases: Record<string, string> = {
    radish: "rabanito",
    lettuce: "lechuga",
    parsley: "perejil",
    tomato: "tomate",
    "black walnut": "nogal negro",
    carrot: "zanahoria",
    pepper: "pimiento",
    chard: "acelga",
    "swiss chard": "acelga",
    spinach: "espinaca",
    beet: "remolacha",
    beetroot: "remolacha",
    basil: "albahaca",
    morrón: "pimiento",
    morron: "pimiento",
    corn: "maíz",
    choclo: "maíz",
    maiz: "maíz",
    maize: "maíz",
    "climbing bean": "poroto trepador",
    "pole bean": "poroto trepador",
    squash: "zapallo",
    arugula: "rúcula",
    rocket: "rúcula",
    rucula: "rúcula",
  };
  return aliases[species] ?? species;
}
export function pairing(left: string, right: string) {
  const pair = [speciesKey(left), speciesKey(right)].sort().join("/");
  if (["maíz/poroto trepador", "maíz/zapallo", "poroto trepador/zapallo"].includes(pair))
    return { label: "garden.goodPair", source: springGuide, guide: "garden.chacraBody" } as const;
  if (["lechuga/tomate", "remolacha/tomate", "lechuga/remolacha"].includes(pair))
    return { label: "garden.goodPair", source: springGuide, guide: "garden.mixedBedBody" } as const;
  if (["lechuga/rabanito", "rabanito/zanahoria", "perejil/tomate"].includes(pair))
    return { label: "garden.goodPair", source: cultivation } as const;
  if (["nogal negro/tomate", "nogal negro/pimiento"].includes(pair))
    return { label: "garden.badPair", source: walnut } as const;
  return { label: "garden.unknownPair", source: undefined } as const;
}
export function seedLife(species: string) {
  const years: Record<string, number> = {
    rabanito: 4,
    perejil: 2,
    lechuga: 3,
    acelga: 4,
    espinaca: 3,
    zanahoria: 3,
    remolacha: 4,
    tomate: 4,
    pimiento: 2,
    albahaca: 4,
    rúcula: 4,
  };
  return years[speciesKey(species)];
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
