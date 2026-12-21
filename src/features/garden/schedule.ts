/**
 * Rutinas de la huerta: cuándo toca cada una, qué cuenta como "hecho" y qué se sugiere según el
 * lugar o el cultivo. Todo sale de las fechas cargadas, sin Internet.
 */
import dayjs from "dayjs";
import { findCrop, sowingMonths, successionDays } from "./crops";
import {
  harvestDate,
  isPerennial,
  treatmentCategories,
  type Action,
  type AreaType,
  type Care,
  type GardenRow,
  type Lot,
  type Product,
  type Routine,
  type Task,
} from "./domain";

/** Qué registro de la bitácora deja cada tarea (sembrar crea una siembra, no un registro). */
export const taskAction: Record<Task, Action> = {
  water: "water",
  fertilize: "apply",
  treat: "apply",
  mow: "mow",
  prune: "prune",
  sow: "note",
  other: "note",
};

/** La tarea que cumple un registro: una aplicación es "tratar" si el insumo es para plagas. */
export function careTask(care: Care, products: Map<string, Product>): Task | undefined {
  switch (care.action) {
    case "water":
      return "water";
    case "mow":
      return "mow";
    case "prune":
      return "prune";
    case "pest":
      return "treat";
    case "apply": {
      const category = care.productId ? products.get(care.productId)?.category : undefined;
      return category && treatmentCategories.includes(category) ? "treat" : "fertilize";
    }
    default:
      return undefined;
  }
}

function sameCrop(a: string, b: string) {
  const left = findCrop(a);
  const right = findCrop(b);
  if (left && right) return left.id === right.id;
  return a.trim().toLocaleLowerCase() === b.trim().toLocaleLowerCase();
}

/** Última vez que se hizo: registros de la bitácora, siembras de la rutina o la fecha declarada. */
export function lastDone(routine: GardenRow<Routine>, rows: GardenRow[]): string | undefined {
  const products = new Map(
    rows.filter((r): r is GardenRow<Product> => r.kind === "product").map((p) => [p.id, p] as const),
  );
  // Los ayudantes firman solo el destino. Para esos riegos usamos la misma regla que la bitácora.
  const plant = routine.task === "water" ? rows.find((r) => r.id === routine.parent) : undefined;
  const dates: string[] = routine.since ? [routine.since] : [];
  for (const row of rows) {
    if (routine.task === "sow") {
      if (
        row.kind === "lot" &&
        row.parent === routine.parent &&
        (row.routineId === routine.id || (routine.species && sameCrop(row.species, routine.species)))
      )
        dates.push(row.date);
      continue;
    }
    if (row.kind !== "care") continue;
    if (row.routineId === routine.id) {
      dates.push(row.date);
      continue;
    }
    if (routine.task === "other") continue;
    const placeWater = row.action === "water" && !row.affectedLots && plant?.kind === "lot" &&
      plant.parent === row.parent && row.date >= (plant.transplant ?? plant.date) &&
      (!plant.finishedOn || row.date <= plant.finishedOn);
    const here = placeWater || row.parent === routine.parent || row.affectedLots?.includes(routine.parent);
    if (here && careTask(row, products) === routine.task) dates.push(row.date);
  }
  return dates.sort().at(-1);
}

/** Corre la fecha al primer día del próximo mes activo, si la rutina es de temporada. */
function inSeason(date: string, months?: number[]) {
  if (!months?.length) return date;
  let day = dayjs(date);
  for (let i = 0; i < 13 && !months.includes(day.month() + 1); i++) day = day.add(1, "month").startOf("month");
  return day.format("YYYY-MM-DD");
}

export interface Due {
  /** Fecha en que toca. */
  due: string;
  /** Días desde hoy: negativo si está atrasada. */
  inDays: number;
  last?: string;
}

/** Cuándo toca: la última vez más el intervalo; si nunca se hizo, hoy. Respeta meses y posposición. */
export function nextDue(routine: GardenRow<Routine>, rows: GardenRow[], today = dayjs().format("YYYY-MM-DD")): Due {
  const last = lastDone(routine, rows);
  let due = inSeason(last ? harvestDate(last, routine.every) : today, routine.months);
  if (routine.snoozed && routine.snoozed > due) due = routine.snoozed;
  return { due, last, inDays: dayjs(due).diff(dayjs(today), "day") };
}

/** Próximas fechas entre `from` y `to` (YYYY-MM-DD), para el Calendario y los avisos. */
export function dueDates(routine: GardenRow<Routine>, rows: GardenRow[], from: string, to: string, today?: string) {
  const out: string[] = [];
  let { due } = nextDue(routine, rows, today);
  for (let i = 0; i < 60 && due < to; i++) {
    if (due >= from) out.push(due);
    due = inSeason(harvestDate(due, routine.every), routine.months);
  }
  return out;
}

export interface Suggestion {
  task: Task;
  every: number;
  months?: number[];
  species?: string;
}

const WARM = [9, 10, 11, 12, 1, 2, 3];
const SUMMER = [10, 11, 12, 1, 2, 3];

/**
 * Rutinas típicas para empezar, orientativas: se ajustan al clima y a la etiqueta de cada
 * producto. El césped sigue la ficha de la Biblioteca (regla del tercio, fertilizar en la época de
 * crecimiento); la siembra continua sale de la guía de cultivos.
 */
export function placeSuggestions(areaType: AreaType | undefined): Suggestion[] {
  switch (areaType) {
    case "lawn":
      return [
        { task: "mow", every: 7, months: WARM.concat(4) },
        { task: "fertilize", every: 45, months: WARM },
      ];
    case "pot":
    case "planter":
      return [
        { task: "water", every: 3 },
        { task: "fertilize", every: 15, months: WARM },
      ];
    case "tray":
      return [{ task: "water", every: 1 }];
    default:
      return [{ task: "water", every: 2, months: SUMMER }];
  }
}

/** Siembra continua para los cultivos rápidos de la guía; fertilizar en las permanentes. */
export function plantSuggestions(lot: Lot, region: string): Suggestion[] {
  const crop = findCrop(lot.species);
  const every = crop && !isPerennial(lot) ? successionDays(crop) : undefined;
  const out: Suggestion[] = [];
  if (crop && every) out.push({ task: "sow", every, months: sowingMonths(crop, region), species: lot.species });
  if (isPerennial(lot)) out.push({ task: "fertilize", every: 30, months: WARM });
  return out;
}
