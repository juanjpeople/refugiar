import type { Rectangle } from "./domain";
export const planner = "https://www.argentina.gob.ar/sites/default/files/planifica_tu_huerta.pdf";
const cultivation = "https://www.argentina.gob.ar/sites/default/files/2023/08/script-tmp-huerta_organica.pdf";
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
  };
  return aliases[species] ?? species;
}
export function pairing(left: string, right: string) {
  const pair = [speciesKey(left), speciesKey(right)].sort().join("/");
  if (["lechuga/rabanito", "rabanito/zanahoria", "perejil/tomate"].includes(pair))
    return { label: "garden.goodPair", source: cultivation } as const;
  if (["nogal negro/tomate", "nogal negro/pimiento"].includes(pair))
    return { label: "garden.badPair", source: walnut } as const;
  return { label: "garden.unknownPair", source: undefined } as const;
}
export function seedLife(species: string) {
  const years: Record<string, number> = { rabanito: 4, perejil: 2 };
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
