export const stages = ["seed", "germination", "seedling", "growth", "harvest", "finished"] as const;
export type Stage = (typeof stages)[number];
/**
 * Tipos de lugar. `planter` es un macetero o jardinera que puede tener macetas adentro; `tray`,
 * una bandeja de almácigo o plantines. Un lugar puede estar dentro de otro (`within`).
 */
export const areaTypes = ["pot", "planter", "bed", "lawn", "orchard", "tray"] as const;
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
  "grown",
] as const;
export type Propagation = (typeof propagations)[number];
/** De temporada: se siembra, se cosecha y termina. Permanente: aromáticas, frutales, ornamentales, césped. */
export const lifecycles = ["seasonal", "perennial"] as const;
export type Lifecycle = (typeof lifecycles)[number];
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
  "move",
] as const;
export type Action = (typeof actions)[number];
/** Lo que se anota a mano desde una planta o un lugar (el trasplante tiene su propio formulario). */
export const manualActions = actions.filter((a) => a !== "move");

export interface Rectangle {
  x: number;
  y: number;
  width: number;
  length: number;
}

/** Un lugar: maceta, macetero, cantero, césped, tierra o almácigo. Ancho y largo en cm; 0 = sin medir. */
export interface Bed extends Rectangle {
  kind: "bed";
  name: string;
  /** Horas de sol al día; 0 = sin dato. */
  sun: number;
  soil: string;
  areaType?: AreaType;
  notes?: string;
  /** Lugar que lo contiene: una maceta dentro de un macetero, un macetero en el balcón. */
  within?: string;
  /** Foto de portada (id de una foto de su bitácora). Sin elegir, se usa la última. */
  cover?: string;
}

/** Una planta o una siembra dentro de un lugar. */
export interface Lot extends Rectangle {
  kind: "lot";
  parent: string;
  species: string;
  variety: string;
  date: string;
  transplant?: string;
  /** Días estimados desde la siembra hasta la cosecha; 0 en las permanentes. */
  days: number;
  stage: Stage;
  group: CropGroup;
  lifecycle?: Lifecycle;
  propagation?: Propagation;
  plantCount?: number;
  notes?: string;
  soil: string;
  packet?: string;
  used?: number;
  finishedOn?: string;
  /**
   * Sin parcela marcada: ocupa todo el lugar a efectos de superficie y no choca con otras
   * siembras. Las plantas nuevas siempre quedan así.
   */
  loose?: boolean;
  /** Siembra creada desde una rutina de siembra continua. */
  routineId?: string;
  /** Planta de la que salió al repartir plantines. */
  from?: string;
  /** Foto de portada (id de una foto de su bitácora). Sin elegir, se usa la última. */
  cover?: string;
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
  /** Cuánto se usó del insumo, en la unidad elegida al anotarlo. */
  spent?: number;
  spentUnit?: string;
  /** Cosa de Inventario descontada y cuánto se descontó de verdad (en su unidad). */
  stockItem?: string;
  stockTaken?: number;
  routineId?: string;
  /** Trasplante: de qué lugar a qué lugar. */
  fromPlace?: string;
  toPlace?: string;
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
export const supplyCategories = [
  "fertilizer",
  "insecticide",
  "fungicide",
  "herbicide",
  "substrate",
  "amendment",
  "other",
] as const;
export type SupplyCategory = (typeof supplyCategories)[number];
/** Categorías que cuentan como "tratar" (plagas y enfermedades) y no como "fertilizar". */
export const treatmentCategories: readonly SupplyCategory[] = ["insecticide", "fungicide", "herbicide"];

/** Un insumo de la huerta. El stock vive en Inventario (`inventoryId`); la dosis es optativa. */
export interface Product {
  kind: "product";
  name: string;
  category?: SupplyCategory;
  brand?: string;
  crop?: string;
  rate?: number;
  unit?: DoseUnit;
  waitDays?: number;
  article?: string;
  instructions?: string;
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

export const tasks = ["water", "fertilize", "mow", "treat", "prune", "sow", "other"] as const;
export type Task = (typeof tasks)[number];

/**
 * Algo que se repite cada tantos días en un lugar o una planta: regar, fertilizar, cortar el
 * pasto o sembrar otra tanda (siembra continua). Con `months`, solo en esos meses.
 */
export interface Routine {
  kind: "routine";
  parent: string;
  task: Task;
  /** Nombre propio para `other` ("Rotar las macetas"). */
  label?: string;
  every: number;
  months?: number[];
  productId?: string;
  /** Cantidad por vez, para descontar del stock sin volver a preguntar. */
  amount?: number;
  amountUnit?: string;
  /** Siembra continua: qué se siembra, de qué sobre y cuántas semillas por tanda. */
  species?: string;
  packet?: string;
  seeds?: number;
  /** Última vez antes de anotarlo en la app. */
  since?: string;
  /** Pospuesta hasta esta fecha. */
  snoozed?: string;
  notes?: string;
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
  | Routine
  | { kind: "settings"; region: string };
export type GardenRow<D extends GardenData = GardenData> = D & {
  id: string;
  createdBy: string;
  createdAt: number;
};

/** Los datos de una fila sin id ni autoría, para volver a guardarla corregida. */
export function rowData<D extends GardenData>(row: GardenRow<D>): D {
  return without(row, "id", "createdAt", "createdBy") as unknown as D;
}

/** Copia sin esas claves (para no arrastrar datos que no corresponden). */
export function without<T extends object, K extends keyof T>(value: T, ...keys: K[]): Omit<T, K> {
  const copy = { ...value };
  for (const key of keys) delete copy[key];
  return copy;
}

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

export function isPerennial(lot: Pick<Lot, "lifecycle">) {
  return lot.lifecycle === "perennial";
}

/** Cosecha estimada de una siembra de temporada; las permanentes no tienen. */
export function expectedHarvest(lot: Pick<Lot, "lifecycle" | "date" | "days">) {
  return isPerennial(lot) || !(lot.days > 0) ? undefined : harvestDate(lot.date, lot.days);
}

/** Superficie en m²; 0 si el lugar no tiene medidas. */
export function areaM2(rect: Pick<Rectangle, "width" | "length">): number {
  return rect.width > 0 && rect.length > 0 ? (rect.width * rect.length) / 10000 : 0;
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

/** Lugares que contienen a `id`, del más cercano al más lejano (corta ciclos). */
export function ancestors(rows: GardenRow[], id: string): GardenRow<Bed>[] {
  const out: GardenRow<Bed>[] = [];
  let current = rows.find((r) => r.id === id);
  while (current?.kind === "bed" && current.within && out.length < 10) {
    const parent = rows.find((r): r is GardenRow<Bed> => r.kind === "bed" && r.id === (current as Bed).within);
    if (!parent || out.some((p) => p.id === parent.id) || parent.id === id) break;
    out.push(parent);
    current = parent;
  }
  return out;
}

/**
 * Foto de portada de un lugar o una planta: la elegida o la última de su bitácora. Una planta sin
 * fotos usa la de su lugar. Un lugar sin fotos usa la de sus plantas o la de lo que tiene adentro.
 */
export function coverEntry(rows: GardenRow[], id: string): GardenRow<Care> | undefined {
  const photos = rows
    .filter((r): r is GardenRow<Care> => r.kind === "care" && r.action === "photo" && !!r.photoId)
    .sort((a, b) => b.date.localeCompare(a.date) || b.createdAt - a.createdAt);
  const latest = (parents: Set<string>) => photos.find((p) => parents.has(p.parent));
  const own = (row: GardenRow<Bed> | GardenRow<Lot>) =>
    (row.cover ? photos.find((p) => p.photoId === row.cover) : undefined) ?? latest(new Set([row.id]));
  const row = rows.find((r) => r.id === id);
  if (row?.kind === "lot") {
    const place = rows.find((r): r is GardenRow<Bed> => r.kind === "bed" && r.id === row.parent);
    return own(row) ?? (place ? own(place) : undefined);
  }
  if (row?.kind !== "bed") return undefined;
  const plantsOf = (ids: Set<string>) =>
    new Set(rows.filter((r) => r.kind === "lot" && ids.has(r.parent) && r.stage !== "finished").map((r) => r.id));
  const inner = new Set(rows.filter((r) => r.kind === "bed" && r.within === row.id).map((r) => r.id));
  return own(row) ?? latest(plantsOf(new Set([row.id]))) ?? latest(inner) ?? latest(plantsOf(inner));
}

/** ¿Hay pasto para cortar? Solo en el césped o en una planta de césped. */
export function hasGrass(rows: GardenRow[], id: string): boolean {
  const row = rows.find((r) => r.id === id);
  if (row?.kind === "bed") return row.areaType === "lawn";
  if (row?.kind === "lot") return row.group === "lawn" || hasGrass(rows, row.parent);
  return false;
}

/** Los lugares que se levantan y se llevan a otro lado: macetas, maceteros y almácigos. */
export function isMovable(place: Bed) {
  return place.areaType === "pot" || place.areaType === "planter" || place.areaType === "tray";
}

/**
 * Lo que tiene sentido anotar en un lugar o una planta. Cortar el pasto solo donde hay césped;
 * cosechar y catar solo en plantas; un almácigo no se poda.
 */
export function actionsFor(rows: GardenRow[], id: string): Action[] {
  const row = rows.find((r) => r.id === id);
  const grass = hasGrass(rows, id);
  if (row?.kind === "bed") {
    if (row.areaType === "lawn") return ["water", "mow", "apply", "photo", "note", "pest"];
    if (row.areaType === "tray") return ["water", "photo", "note", "pest", "thin"];
    return ["water", "apply", "photo", "note", "pest", "prune", "thin"];
  }
  if (row?.kind === "lot") {
    const picked = rows.some((r) => r.kind === "care" && r.action === "pick" && r.parent === id);
    return [
      "water",
      ...(grass ? (["mow"] as const) : []),
      "pick",
      "apply",
      "photo",
      "note",
      "pest",
      ...(grass ? [] : (["prune", "thin"] as const)),
      ...(picked ? (["taste"] as const) : []),
    ];
  }
  return [];
}

/** Rutinas que corresponden a un lugar o una planta (sin "cortar el pasto" donde no hay). */
export function tasksFor(rows: GardenRow[], id: string): Task[] {
  return tasks.filter((task) => task !== "mow" || hasGrass(rows, id));
}
