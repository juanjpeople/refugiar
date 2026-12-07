export const stages = ["seed", "germination", "seedling", "growth", "harvest", "finished"] as const;
export type Stage = (typeof stages)[number];
export const areaTypes = ["bed", "lawn", "pot", "orchard"] as const;
export type AreaType = (typeof areaTypes)[number];
export const groups = ["leaf", "root", "fruit", "legume", "herb", "lawn", "ornamental"] as const;
export type CropGroup = (typeof groups)[number];
export const propagations = [
  "directSeed",
  "nurserySeed",
  "plug",
  "cutting",
  "division",
  "bulb",
  "sod",
] as const;
export type Propagation = (typeof propagations)[number];
export const actions = [
  "water",
  "mow",
  "note",
  "photo",
  "thin",
  "prune",
  "pest",
  "apply",
  "pick",
  "taste",
] as const;
export type Action = (typeof actions)[number];

export interface Rectangle {
  x: number;
  y: number;
  width: number;
  length: number;
}

export interface Bed extends Rectangle {
  kind: "bed";
  name: string;
  sun: number;
  soil: string;
  areaType?: AreaType;
  notes?: string;
}

export interface Lot extends Rectangle {
  kind: "lot";
  parent: string;
  species: string;
  variety: string;
  date: string;
  transplant?: string;
  days: number;
  stage: Stage;
  group: CropGroup;
  propagation?: Propagation;
  plantCount?: number;
  notes?: string;
  soil: string;
  packet?: string;
  used?: number;
  finishedOn?: string;
  /**
   * Siembra sin lugar en el croquis: ocupa todo el sector a efectos de superficie y no choca con
   * otras siembras. Así se anota en segundos y se puede ubicar después.
   */
  loose?: boolean;
}

export interface Care {
  kind: "care";
  parent: string;
  action: Action;
  date: string;
  note: string;
  product?: string;
  dose?: string;
  waitDays?: number;
  cutHeightCm?: number;
  volumeLiters?: number;
  grams?: number;
  units?: number;
  flavor?: string;
  texture?: string;
  aroma?: string;
  photoId?: string;
  harvestId?: string;
  affectedLots?: string[];
  measurements?: { fieldId: string; name: string; unit?: string; value: string }[];
  productId?: string;
  rate?: number;
  unit?: DoseUnit;
  basis?: number;
}

export interface Packet {
  kind: "packet";
  species: string;
  variety: string;
  origin: string;
  year: number;
  count: number;
  seedSource?: "purchased" | "collected" | "exchanged";
  testedOn?: string;
  tested?: number;
  sprouted?: number;
}

export const doseUnits = ["ml/L", "g/L", "g/m²", "ml/m²"] as const;
export type DoseUnit = (typeof doseUnits)[number];
export interface Product {
  kind: "product";
  name: string;
  brand?: string;
  crop: string;
  rate: number;
  unit: DoseUnit;
  waitDays: number;
  article?: string;
  instructions: string;
  inventoryId?: string;
  articleIds?: string[];
}
export interface FieldDefinition {
  kind: "field";
  name: string;
  unit?: string;
  fieldType: "number" | "text";
  appliesTo?: Action;
}
export interface GardenArticle {
  kind: "article";
  name: string;
  article?: string;
  instructions: string;
}
export interface Preparation {
  kind: "preparation";
  name: string;
  place: string;
  date: string;
  ingredients: string;
  instructions: string;
  inspectOn: string;
  status: "started" | "curing" | "ready" | "usedUp";
}
export const regions = ["AMBA / Pampa húmeda", "Cuyo", "Patagonia", "NOA", "NEA"];
export interface SowingWindow {
  kind: "window";
  region: string;
  species: string;
  variety?: string;
  place: string;
  months: number[];
  method: "direct" | "nursery" | "plantOut";
  instructions: string;
}
export type GardenData =
  | SowingWindow
  | { kind: "stageChange"; parent: string; stage: Stage; date: string }
  | Preparation
  | Product
  | FieldDefinition
  | GardenArticle
  | { kind: "grant"; memberId: string; enabled: boolean }
  | Bed
  | Lot
  | Care
  | Packet
  | { kind: "settings"; region: string };
export type GardenRow<D extends GardenData = GardenData> = D & {
  id: string;
  createdBy: string;
  createdAt: number;
};

export function overlaps(a: Rectangle, b: Rectangle) {
  return a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.length && b.y < a.y + a.length;
}

export function validRectangle(rect: Rectangle) {
  return (
    [rect.x, rect.y, rect.width, rect.length].every(Number.isSafeInteger) &&
    rect.x >= 0 &&
    rect.y >= 0 &&
    rect.width > 0 &&
    rect.length > 0
  );
}

export function harvestDate(date: string, days: number) {
  const end = new Date(date + "T12:00:00Z");
  end.setUTCDate(end.getUTCDate() + days);
  return end.toISOString().slice(0, 10);
}

export function areaM2(rect: Pick<Rectangle, "width" | "length">): number {
  return (rect.width * rect.length) / 10000;
}

export function formatReadableDose(rate: number, basis: number, unit: DoseUnit, locale: string): string {
  const total = Number((rate * basis).toFixed(4));
  const base = unit.split("/")[0];
  const formatted = total.toLocaleString(locale, { maximumFractionDigits: 2 }) + " " + base;
  if (total < 1000) return formatted;
  const scaled = (total / 1000).toLocaleString(locale, { maximumFractionDigits: 2 });
  const scaledUnit = base === "g" ? "kg" : "L";
  return `${formatted} (${scaled} ${scaledUnit})`;
}
