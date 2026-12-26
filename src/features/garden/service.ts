import { cleanWebP } from "./photo";
import dayjs from "dayjs";
import { assertCan, type Actor } from "@/lib/auth/permissions";
import { db } from "@/lib/db";
import { api } from "@/lib/cloud/api";
import { getSyncLink } from "@/lib/sync/middleware";
import { PermissionError, ValidationError } from "@/lib/errors";
import { createId } from "@/lib/id";
import { compressImage } from "@/lib/images";
import { PHOTO_LIMITS } from "@/features/media/domain";
import { newPhotoKey, queuePhotoDeletes } from "@/lib/sync/photos";
import type { NewInventoryItem } from "@/features/inventory/domain";
import { convertQuantity } from "@/features/inventory/quantity";
import { consumeWithin, createInventoryItem, QUANTITY_TABLES, restockWithin } from "@/features/inventory/service";
import { findCrop } from "./crops";
import {
  actions,
  ancestors,
  areaM2,
  areaTypes,
  doseUnits,
  groups,
  harvestDate,
  isMovable,
  lifecycles,
  overlaps,
  propagations,
  rowData,
  stages,
  supplyCategories,
  tasks,
  validRectangle,
  without,
  type AreaType,
  type GardenData,
  type GardenRow,
  type Lifecycle,
  type Product,
  type Propagation,
  type Routine,
  type Stage,
} from "./domain";
import { taskAction } from "./schedule";

function invalid(): never {
  throw new ValidationError("garden.invalid");
}
function dateValid(date: string | undefined): date is string {
  return (
    typeof date === "string" &&
    /^\d{4}-\d{2}-\d{2}$/.test(date) &&
    Number.isFinite(Date.parse(date)) &&
    harvestDate(date, 0) === date
  );
}
const today = () => dayjs().format("YYYY-MM-DD");

/** La huerta escribe en su tabla, en fotos y, al aplicar un insumo, en el stock de Inventario. */
const gardenTables = () => [db.garden, db.photos, db.photoDeletes, db.members, ...QUANTITY_TABLES()];

async function preparePhoto(file: File) {
  if (file.size > PHOTO_LIMITS.maxInputBytes) throw new ValidationError("errors.validation.imageTooLarge");
  for (const maxSide of [1600, 1280, 960, 640, 400]) {
    const image = await compressImage(file, {
      maxSide,
      thumbSide: Math.min(320, maxSide / 2),
      quality: 0.72,
    });
    if (image.blob.type !== "image/webp" || image.thumb.type !== "image/webp") break;
    if (image.blob.size <= 150000 && image.thumb.size <= 20000) {
      if ((await cleanWebP(image.blob)) && (await cleanWebP(image.thumb))) return image;
      break;
    }
  }
  throw new ValidationError("garden.photoError");
}

const EDITABLE: GardenData["kind"][] = [
  "product",
  "article",
  "field",
  "bed",
  "lot",
  "packet",
  "preparation",
  "window",
  "care",
  "routine",
];

/** Un insumo válido: nombre, y la dosis y la carencia solo si se cargan. */
function checkProduct(data: Product) {
  if (!data.name.trim() || (data.article && !/^https:\/\/[^\s]+$/i.test(data.article))) invalid();
  if (data.category != null && !supplyCategories.includes(data.category)) invalid();
  if (
    data.rate != null &&
    (!Number.isFinite(data.rate) || data.rate <= 0 || !data.unit || !doseUnits.includes(data.unit))
  )
    invalid();
  if (data.waitDays != null && (!Number.isInteger(data.waitDays) || data.waitDays < 0 || data.waitDays > 3650))
    invalid();
}

export async function addGardenRecord(actor: Actor | null, data: GardenData, file?: File, editId?: string) {
  if (!actor || data.kind === "grant" || data.kind === "stageChange") throw new PermissionError("garden.manage");
  const child = actor.role === "kid";
  if (!child) assertCan(actor, "garden.manage");
  if (child && (data.kind !== "care" || !["water", "photo"].includes(data.action)))
    throw new PermissionError("garden.manage");
  const id = editId ?? createId();
  const photo = file ? await preparePhoto(file) : undefined;
  return db.transaction("rw", gardenTables(), async () => {
    const original = editId ? await db.garden.get(editId) : undefined;
    if (editId && (child || !original || original.kind !== data.kind || !EDITABLE.includes(data.kind))) invalid();
    if (child) {
      const grant = await db.garden.get("grant:" + actor.id);
      if (grant?.kind !== "grant" || !grant.enabled) throw new PermissionError("garden.manage");
    }
    if (
      data.kind === "window" &&
      (!data.species.trim() ||
        !data.place.trim() ||
        !data.months?.length ||
        data.months.some((m) => !Number.isInteger(m) || m < 1 || m > 12))
    )
      invalid();
    if (data.kind === "article" && (!data.name.trim() || (data.article && !/^https:\/\/[^\s]+$/i.test(data.article))))
      invalid();
    if (data.kind === "product") checkProduct(data);
    if (
      data.kind === "preparation" &&
      (!data.name.trim() ||
        !data.place.trim() ||
        !dateValid(data.date) ||
        !dateValid(data.inspectOn) ||
        data.inspectOn < data.date ||
        !data.ingredients.trim() ||
        !data.instructions.trim())
    )
      invalid();
    if (data.kind === "field" && (!data.name.trim() || !["number", "text"].includes(data.fieldType)))
      invalid();

    if (data.kind === "bed") {
      if (data.areaType !== undefined && !areaTypes.includes(data.areaType)) invalid();
      // La ficha no edita la portada: corregir el lugar no la pierde.
      if (original?.kind === "bed" && original.cover && data.cover === undefined) data = { ...data, cover: original.cover };
      if (
        !data.name.trim() ||
        ![data.x, data.y, data.width, data.length].every((n) => Number.isSafeInteger(n) && n >= 0) ||
        data.width > 0 !== data.length > 0 ||
        !(data.sun >= 0 && data.sun <= 24)
      )
        invalid();
      if (data.within) {
        // No puede quedar adentro de sí mismo ni de algo que ya está adentro suyo.
        let cursor = await db.garden.get(data.within);
        if (cursor?.kind !== "bed") invalid();
        for (let depth = 0; cursor?.kind === "bed" && depth < 10; depth++) {
          if (cursor.id === id) invalid();
          cursor = cursor.within ? await db.garden.get(cursor.within) : undefined;
        }
      }
      if (editId) {
        // Las plantas sin parcela siguen ocupando todo el lugar cuando cambian sus medidas.
        const loose = await db.garden.where("parent").equals(id).toArray();
        for (const r of loose)
          if (r.kind === "lot" && r.loose && (r.width !== data.width || r.length !== data.length))
            await db.garden.put({ ...r, x: 0, y: 0, width: data.width, length: data.length });
      }
    }

    if (data.kind === "lot") {
      if (data.lifecycle !== undefined && !lifecycles.includes(data.lifecycle)) invalid();
      if (original?.kind === "lot") {
        // La parcela marcada se conserva para que corregir la ficha no reescriba el rendimiento.
        // La fecha de siembra se corrige siempre que no quede después de algo ya registrado.
        const newDate = data.date;
        if (newDate !== original.date) {
          const later = await db.garden.where("parent").equals(original.id).toArray();
          if (
            !dateValid(newDate) ||
            later.some((r) => (r.kind === "care" || r.kind === "stageChange") && r.date < newDate)
          )
            throw new ValidationError("garden.sowDateLater");
        }
        const moved = data.parent !== original.parent;
        data = {
          ...original,
          parent: data.parent,
          date: newDate,
          species: data.species,
          variety: data.variety,
          group: data.group,
          lifecycle: data.lifecycle,
          transplant: data.transplant,
          days: data.days,
          propagation: data.propagation,
          plantCount: data.plantCount,
          notes: data.notes,
          // En otro lugar, la parcela vieja ya no aplica.
          ...(moved ? { loose: true } : {}),
        };
      }
      const bed = await db.garden.get(data.parent);
      if (bed?.kind !== "bed") invalid();
      if (data.loose) data = { ...data, loose: true, x: 0, y: 0, width: bed.width, length: bed.length };
      const perennial = data.lifecycle === "perennial";
      if (
        !data.species.trim() ||
        !groups.includes(data.group) ||
        !stages.includes(data.stage) ||
        (data.propagation != null && !propagations.includes(data.propagation)) ||
        (data.plantCount != null && (!Number.isSafeInteger(data.plantCount) || data.plantCount <= 0)) ||
        !dateValid(data.date) ||
        (!data.loose &&
          (!validRectangle(data) || data.x + data.width > bed.width || data.y + data.length > bed.length)) ||
        !(perennial ? data.days >= 0 : data.days > 0)
      )
        invalid();
      if (data.transplant && (!dateValid(data.transplant) || data.transplant < data.date)) invalid();
      if (!data.loose) {
        const siblings = await db.garden.where("parent").equals(bed.id).toArray();
        const rect = data;
        if (
          siblings.some(
            (s) =>
              s.kind === "lot" &&
              s.id !== id &&
              !s.loose &&
              (!s.finishedOn || s.finishedOn > rect.date) &&
              (!rect.finishedOn || rect.finishedOn > s.date) &&
              overlaps(s, rect),
          )
        )
          throw new ValidationError("garden.overlap");
      }
      data = { ...data, soil: original?.kind === "lot" ? original.soil : bed.soil };
      if (data.packet && !original) {
        const packet = await db.garden.get(data.packet);
        if (packet?.kind !== "packet" || !data.used || data.used < 1) invalid();
        const packetId = packet.id;
        const lots = await db.garden.where("kind").equals("lot").toArray();
        const used = lots.reduce(
          (n, l) => n + (l.kind === "lot" && l.packet === packetId ? (l.used ?? 0) : 0),
          0,
        );
        if (used + data.used > packet.count) throw new ValidationError("garden.packetShort");
      }
    }

    if (data.kind === "care") {
      if (!actions.includes(data.action)) invalid();
      const target = await db.garden.get(data.parent);
      if (!target || (target.kind !== "lot" && target.kind !== "bed") || !dateValid(data.date)) invalid();
      if (target.kind === "lot" && data.date < target.date) invalid();
      if (
        data.cutHeightCm != null &&
        (!Number.isFinite(data.cutHeightCm) || data.cutHeightCm <= 0 || data.cutHeightCm > 50)
      )
        invalid();
      if (
        data.volumeLiters != null &&
        (!Number.isFinite(data.volumeLiters) || data.volumeLiters <= 0 || data.volumeLiters > 100000)
      )
        invalid();
      if (original?.kind === "care") {
        // Al corregir, la foto queda y el stock se devuelve antes de volver a descontar.
        if (original.stockItem && original.stockTaken) await restockWithin(actor, original.stockItem, original.stockTaken);
        data = { ...data, photoId: original.photoId, stockItem: undefined, stockTaken: undefined };
      }
      // Un ayudante riega o saca fotos del lugar sin tocar qué plantas alcanza una aplicación.
      if (target.kind === "bed" && (data.action === "pick" || data.action === "taste")) invalid();
      if (target.kind === "bed" && !child) {
        const date = data.date;
        const crops = await db.garden.where("parent").equals(target.id).toArray();
        data = {
          ...data,
          affectedLots: crops
            .filter((r) => r.kind === "lot" && r.date <= date && (!r.finishedOn || r.finishedOn >= date))
            .map((r) => r.id),
        };
      }
      if (data.action === "apply") {
        const product = data.productId ? await db.garden.get(data.productId) : undefined;
        if (data.productId && product?.kind !== "product") invalid();
        if (product?.kind === "product") {
          data = { ...data, product: product.name, waitDays: product.waitDays ?? 0 };
          if (product.rate && product.unit && data.basis != null) {
            if (!Number.isFinite(data.basis) || data.basis <= 0) invalid();
            data = {
              ...data,
              rate: product.rate,
              unit: product.unit,
              dose: Number((product.rate * data.basis).toFixed(4)) + " " + product.unit.split("/")[0],
            };
          } else data = { ...data, rate: undefined, unit: undefined, basis: undefined };
        }
        if (data.spent != null) {
          if (!Number.isFinite(data.spent) || data.spent <= 0) invalid();
          if (!data.dose?.trim()) data = { ...data, dose: [data.spent, data.spentUnit].filter(Boolean).join(" ") };
        }
        if (
          !data.product?.trim() ||
          (data.waitDays != null && (!Number.isInteger(data.waitDays) || data.waitDays < 0))
        )
          invalid();
        data = { ...data, waitDays: data.waitDays ?? 0 };
        // Lo aplicado sale del stock de Inventario, en la unidad de la cosa guardada.
        if (product?.kind === "product" && product.inventoryId && data.spent) {
          const item = await db.inventory.get(product.inventoryId);
          if (item) {
            const amount = convertQuantity(data.spent, data.spentUnit || item.unit, item.unit);
            if (amount === null) throw new ValidationError("garden.stockUnit");
            const plan = await consumeWithin(actor, item.id, amount);
            if (plan && plan.consumed > 0) data = { ...data, stockItem: item.id, stockTaken: plan.consumed };
          }
        }
      }
      if (data.action === "pick") {
        if (!(Number(data.grams) > 0 || Number(data.units) > 0)) invalid();
        if (target.kind !== "lot") invalid();
      }
      if (data.action === "taste") {
        const harvest = data.harvestId && (await db.garden.get(data.harvestId));
        if (
          !harvest ||
          harvest.kind !== "care" ||
          harvest.action !== "pick" ||
          harvest.parent !== data.parent ||
          data.date < harvest.date
        )
          invalid();
      }
      if (data.action === "photo" && !original) {
        if (!photo) invalid();
        const photoId = createId();
        const gardener = child ? (await db.members.get(actor.id))?.userId : undefined;
        await db.photos.add({
          ...photo,
          ...(gardener ? { gardener } : {}),
          id: photoId,
          ownerType: "garden",
          ownerId: id,
          key: newPhotoKey(),
          mime: "image/webp",
          createdAt: Date.now(),
          createdBy: actor.id,
        });
        data = { ...data, photoId };
      }
    }

    if (data.kind === "routine") {
      const target = await db.garden.get(data.parent);
      if (!target || (target.kind !== "bed" && target.kind !== "lot")) invalid();
      if (
        !tasks.includes(data.task) ||
        !Number.isInteger(data.every) ||
        data.every < 1 ||
        data.every > 365 ||
        data.months?.some((m) => !Number.isInteger(m) || m < 1 || m > 12) ||
        (data.task === "other" && !data.label?.trim()) ||
        (data.task === "sow" && !data.species?.trim()) ||
        (data.amount != null && !(data.amount > 0)) ||
        (data.seeds != null && !(Number.isInteger(data.seeds) && data.seeds > 0)) ||
        (data.since != null && !dateValid(data.since)) ||
        (data.snoozed != null && !dateValid(data.snoozed))
      )
        invalid();
      if (data.productId && (await db.garden.get(data.productId))?.kind !== "product") invalid();
      if (data.packet && (await db.garden.get(data.packet))?.kind !== "packet") invalid();
    }

    if (data.kind === "packet" && (data.tested != null || data.sprouted != null || data.testedOn)) {
      if (
        !(Number(data.tested) > 0) ||
        data.sprouted == null ||
        data.sprouted < 0 ||
        !data.testedOn ||
        !dateValid(data.testedOn)
      )
        invalid();
    }
    if (
      data.kind === "packet" &&
      (!data.species.trim() || !(data.count >= 0) || (data.sprouted ?? 0) > (data.tested ?? 0))
    )
      invalid();
    const row: GardenRow = {
      ...data,
      id: data.kind === "settings" ? "settings" : id,
      createdAt: original?.createdAt ?? Date.now(),
      createdBy: original?.createdBy ?? actor.id,
    };
    await db.garden.put(row);
    return row.id;
  });
}

export async function setGardenHelper(actor: Actor | null, memberId: string, enabled: boolean) {
  assertCan(actor, "members.manage");
  const member = await db.members.get(memberId);
  if (member?.role !== "kid") invalid();
  const link = getSyncLink();
  if (link && member.userId) {
    await api("POST", `/households/${link.householdId}/garden-helpers/${encodeURIComponent(member.userId)}`, {
      enabled,
    });
  }
  await db.garden.put({
    id: "grant:" + memberId,
    kind: "grant",
    memberId,
    enabled,
    createdBy: actor.id,
    createdAt: Date.now(),
  });
}

/** Cambia la etapa hacia adelante o hacia atrás (para corregir un toque de más). */
export async function changeStage(
  actor: Actor | null,
  id: string,
  stage: Stage,
  date = today(),
  options?: { markTransplant?: boolean },
) {
  assertCan(actor, "garden.manage");
  await db.transaction("rw", db.garden, async () => {
    const lot = await db.garden.get(id);
    if (lot?.kind !== "lot" || !stages.includes(stage) || stage === lot.stage) invalid();
    if (!dateValid(date) || date < lot.date) invalid();
    await db.garden.add({
      kind: "stageChange",
      id: createId(),
      parent: id,
      stage,
      date,
      createdBy: actor.id,
      createdAt: Date.now(),
    });
    await db.garden.put({
      ...without(lot, "finishedOn"),
      stage,
      ...(options?.markTransplant ? { transplant: date } : {}),
      ...(stage === "finished" ? { finishedOn: date } : {}),
    });
  });
}

export interface PlaceDraft {
  name: string;
  areaType: AreaType;
  within?: string;
}

/** Crea un lugar con solo nombre y tipo; las medidas se cargan después si hacen falta. */
export async function addPlace(actor: Actor | null, place: PlaceDraft) {
  return addGardenRecord(actor, {
    kind: "bed",
    name: place.name.trim(),
    areaType: place.areaType,
    ...(place.within ? { within: place.within } : {}),
    sun: 0,
    soil: "",
    x: 0,
    y: 0,
    width: 0,
    length: 0,
  });
}

export interface PlantInput {
  species: string;
  variety?: string;
  date: string;
  placeId?: string;
  newPlace?: PlaceDraft;
  lifecycle: Lifecycle;
  propagation?: Propagation;
  plantCount?: number;
  group?: (typeof groups)[number];
  days?: number;
  packet?: string;
  used?: number;
  notes?: string;
  routineId?: string;
  /** Siembra continua: repetir esta siembra cada tantos días en esos meses. */
  succession?: { every: number; months?: number[] };
}

function startStage(lifecycle: Lifecycle, propagation?: Propagation): Stage {
  if (lifecycle === "perennial" || propagation === "grown" || propagation === "division" || propagation === "sod")
    return "growth";
  if (propagation === "plug" || propagation === "cutting") return "seedling";
  return "seed";
}

/**
 * Anota una planta o una siembra: qué, cuándo y dónde. Si el lugar es nuevo lo crea. Con
 * `succession`, deja también la rutina para sembrar la próxima tanda.
 */
export async function addPlant(actor: Actor | null, input: PlantInput) {
  if (!input.species.trim() || !dateValid(input.date) || (!input.placeId && !input.newPlace?.name.trim()))
    invalid();
  if (!lifecycles.includes(input.lifecycle)) invalid();
  const crop = findCrop(input.species);
  const perennial = input.lifecycle === "perennial";
  const placeId = input.placeId ?? (await addPlace(actor, input.newPlace!));
  const lotId = await addGardenRecord(actor, {
    kind: "lot",
    parent: placeId,
    species: input.species.trim(),
    variety: input.variety?.trim() ?? "",
    date: input.date,
    days: perennial ? 0 : input.days || crop?.days || 60,
    stage: startStage(input.lifecycle, input.propagation),
    group: input.group ?? crop?.group ?? (perennial ? "ornamental" : "leaf"),
    lifecycle: input.lifecycle,
    soil: "",
    loose: true,
    x: 0,
    y: 0,
    width: 0,
    length: 0,
    ...(input.propagation ? { propagation: input.propagation } : {}),
    ...(input.plantCount ? { plantCount: input.plantCount } : {}),
    ...(input.packet ? { packet: input.packet, used: input.used || 1 } : {}),
    ...(input.notes?.trim() ? { notes: input.notes.trim() } : {}),
    ...(input.routineId ? { routineId: input.routineId } : {}),
  });
  const routineId =
    input.succession && !perennial
      ? await addGardenRecord(actor, {
          kind: "routine",
          parent: placeId,
          task: "sow",
          species: input.species.trim(),
          every: input.succession.every,
          ...(input.succession.months?.length ? { months: input.succession.months } : {}),
          ...(input.packet ? { packet: input.packet, seeds: input.used || 1 } : {}),
          since: input.date,
        })
      : undefined;
  return { placeId, lotId, routineId };
}

export interface MoveInput {
  placeId?: string;
  newPlace?: PlaceDraft;
  /** Cuántas plantas van: menos que el total reparte los plantines y deja el resto. */
  count?: number;
  date: string;
}

/**
 * Trasplanta: mueve la planta a otro lugar (o la deja donde está y anota la fecha). Con `count`
 * menor al total, separa esas plantas en una planta nueva del destino.
 */
export async function movePlant(actor: Actor | null, lotId: string, input: MoveInput) {
  assertCan(actor, "garden.manage");
  if (!dateValid(input.date) || (!input.placeId && !input.newPlace?.name.trim())) invalid();
  const placeId = input.placeId ?? (await addPlace(actor, input.newPlace!));
  return db.transaction("rw", db.garden, async () => {
    const lot = await db.garden.get(lotId);
    const place = await db.garden.get(placeId);
    if (lot?.kind !== "lot" || place?.kind !== "bed" || input.date < lot.date) invalid();
    const total = lot.plantCount ?? 0;
    const count = input.count;
    if (count != null && (!Number.isSafeInteger(count) || count < 1 || (total && count > total))) invalid();
    const moved = placeId !== lot.parent;
    const size = { x: 0, y: 0, width: place.width, length: place.length, loose: true };
    let target = lot.id;
    if (count && total && count < total) {
      // Repartir plantines: la nueva planta guarda de dónde salió; las semillas se cuentan una vez.
      target = createId();
      await db.garden.put({
        ...without(lot, "packet", "used", "routineId", "finishedOn"),
        ...size,
        id: target,
        parent: placeId,
        plantCount: count,
        transplant: input.date,
        stage: lot.stage === "seed" || lot.stage === "germination" ? "seedling" : lot.stage,
        from: lot.id,
        createdAt: Date.now(),
        createdBy: actor.id,
      });
      await db.garden.put({ ...lot, plantCount: total - count });
    } else {
      await db.garden.put({
        ...lot,
        ...(moved ? { ...size, parent: placeId } : {}),
        transplant: input.date,
      });
    }
    if (moved || target !== lot.id)
      await db.garden.add({
        kind: "care",
        id: createId(),
        parent: target,
        action: "move",
        date: input.date,
        note: "",
        fromPlace: lot.parent,
        toPlace: placeId,
        createdAt: Date.now(),
        createdBy: actor.id,
      });
    return { lotId: target, placeId };
  });
}

/**
 * Lleva una maceta, un macetero o un almácigo a otro lugar (o lo deja suelto, sin `within`) y lo
 * anota en su bitácora: de dónde a dónde y cuándo. Las plantas van con él.
 */
export async function movePlace(actor: Actor | null, id: string, input: { within?: string; newPlace?: PlaceDraft; date: string }) {
  assertCan(actor, "garden.manage");
  if (!dateValid(input.date)) invalid();
  const within = input.newPlace?.name.trim() ? await addPlace(actor, input.newPlace) : input.within || undefined;
  return db.transaction("rw", db.garden, async () => {
    const place = await db.garden.get(id);
    if (place?.kind !== "bed" || !isMovable(place)) invalid();
    if (within) {
      const target = await db.garden.get(within);
      if (target?.kind !== "bed" || within === id) invalid();
      // No se puede meter adentro de algo que ya está adentro suyo.
      const rows = await db.garden.where("kind").equals("bed").toArray();
      if (ancestors(rows, within).some((p) => p.id === id)) invalid();
    }
    if ((place.within ?? undefined) === within) return id;
    const next = { ...place, ...(within ? { within } : {}) };
    if (!within) delete next.within;
    await db.garden.put(next);
    await db.garden.add({
      kind: "care",
      id: createId(),
      parent: id,
      action: "move",
      date: input.date,
      note: "",
      ...(place.within ? { fromPlace: place.within } : {}),
      ...(within ? { toPlace: within } : {}),
      createdAt: Date.now(),
      createdBy: actor.id,
    });
    return id;
  });
}

/** Elige la foto de portada de un lugar o una planta (sin foto, vuelve a la última de la bitácora). */
export async function setCover(actor: Actor | null, id: string, photoId?: string) {
  assertCan(actor, "garden.manage");
  await db.transaction("rw", db.garden, async () => {
    const row = await db.garden.get(id);
    if (row?.kind !== "bed" && row?.kind !== "lot") invalid();
    if (photoId) {
      const photos = await db.garden.where("kind").equals("care").toArray();
      if (!photos.some((r) => r.kind === "care" && r.photoId === photoId)) invalid();
    }
    const next = { ...row, cover: photoId };
    if (!photoId) delete next.cover;
    await db.garden.put(next);
  });
}

/** Borra un lugar vacío (sin plantas, registros ni lugares adentro). Sus rutinas se van con él. */
export async function removePlace(actor: Actor | null, id: string) {
  assertCan(actor, "garden.manage");
  await db.transaction("rw", db.garden, async () => {
    const place = await db.garden.get(id);
    if (place?.kind !== "bed") invalid();
    const children = await db.garden.where("parent").equals(id).toArray();
    const inner = (await db.garden.where("kind").equals("bed").toArray()).some(
      (b) => b.kind === "bed" && b.within === id,
    );
    if (inner || children.some((r) => r.kind !== "routine")) throw new ValidationError("garden.placeNotEmpty");
    await db.garden.bulkDelete([...children.map((r) => r.id), id]);
  });
}

/** Borra una planta cargada por error, si todavía no tiene registros. Si los tiene, se termina. */
export async function removePlant(actor: Actor | null, id: string) {
  assertCan(actor, "garden.manage");
  await db.transaction("rw", db.garden, async () => {
    const lot = await db.garden.get(id);
    if (lot?.kind !== "lot") invalid();
    const children = await db.garden.where("parent").equals(id).toArray();
    const cares = await db.garden.where("parent").equals(lot.parent).toArray();
    if (
      children.some((r) => r.kind !== "routine") ||
      cares.some((r) => r.kind === "care" && r.affectedLots?.includes(id))
    )
      throw new ValidationError("garden.plantHasRecords");
    await db.garden.bulkDelete([...children.map((r) => r.id), id]);
  });
}

export async function removeCare(actor: Actor | null, id: string) {
  assertCan(actor, "garden.manage");
  await db.transaction("rw", gardenTables(), async () => {
    const row = await db.garden.get(id);
    if (row?.kind !== "care") invalid();
    const related = await db.garden.where("parent").equals(row.parent).toArray();
    if (related.some((e) => e.kind === "care" && e.harvestId === id)) invalid();
    if (row.photoId) {
      const photo = await db.photos.get(row.photoId);
      if (photo?.ownerType === "garden" && photo.ownerId === id) {
        await queuePhotoDeletes([photo.id], photo.gardener);
        await db.photos.delete(photo.id);
      }
    }
    // Lo que se había descontado vuelve al stock.
    if (row.stockItem && row.stockTaken) await restockWithin(actor, row.stockItem, row.stockTaken);
    await db.garden.delete(id);
  });
}

export async function removeRoutine(actor: Actor | null, id: string) {
  assertCan(actor, "garden.manage");
  const row = await db.garden.get(id);
  if (row?.kind !== "routine") invalid();
  await db.garden.delete(id);
}

/** Pospone una rutina hasta una fecha. */
export async function snoozeRoutine(actor: Actor | null, id: string, until: string) {
  const row = await db.garden.get(id);
  if (row?.kind !== "routine") invalid();
  return addGardenRecord(actor, { ...rowData(row), snoozed: until }, undefined, id);
}

/** Lo que se usa por vez: lo guardado en la rutina o la dosis por m² del lugar. */
export function routineAmount(
  routine: Routine,
  product: Product | undefined,
  surfaceM2: number,
): { amount: number; unit: string; basis?: number } | undefined {
  if (routine.amount) return { amount: routine.amount, unit: routine.amountUnit ?? "" };
  if (product?.rate && product.unit?.endsWith("/m²") && surfaceM2 > 0)
    return {
      amount: Number((product.rate * surfaceM2).toFixed(3)),
      unit: product.unit.startsWith("g") ? "gr" : "ml",
      basis: Number(surfaceM2.toFixed(2)),
    };
  return undefined;
}

/**
 * Marca una rutina como hecha hoy. Sembrar crea la tanda nueva; fertilizar o tratar descuentan
 * del stock lo que se usa por vez. Devuelve qué se creó, para poder deshacerlo.
 */
export async function doRoutine(
  actor: Actor | null,
  routineId: string,
  date = today(),
): Promise<{ careId?: string; lotId?: string }> {
  const routine = await db.garden.get(routineId);
  if (routine?.kind !== "routine") invalid();
  const target = await db.garden.get(routine.parent);
  if (target?.kind !== "bed" && target?.kind !== "lot") invalid();
  const own = actor?.role === "kid" ? {} : { routineId };
  if (routine.task === "sow") {
    const placeId = target.kind === "bed" ? target.id : target.parent;
    const { lotId } = await addPlant(actor, {
      species: routine.species ?? "",
      date,
      placeId,
      lifecycle: "seasonal",
      ...(routine.packet ? { packet: routine.packet, used: routine.seeds || 1 } : {}),
      routineId,
    });
    return { lotId };
  }
  if (routine.task === "fertilize" || routine.task === "treat") {
    const product = routine.productId ? await db.garden.get(routine.productId) : undefined;
    if (product?.kind !== "product") throw new ValidationError("garden.routineNeedsProduct");
    const place = target.kind === "bed" ? target : await db.garden.get(target.parent);
    const surface = target.kind === "lot" ? areaM2(target) : place?.kind === "bed" ? areaM2(place) : 0;
    const use = routineAmount(routine, product, surface);
    if (!use) throw new ValidationError("garden.routineNeedsProduct");
    const careId = await addGardenRecord(actor, {
      kind: "care",
      parent: target.id,
      action: "apply",
      date,
      note: "",
      productId: product.id,
      spent: use.amount,
      spentUnit: use.unit,
      ...(use.basis ? { basis: use.basis } : {}),
      ...own,
    });
    return { careId };
  }
  const careId = await addGardenRecord(actor, {
    kind: "care",
    parent: target.id,
    action: taskAction[routine.task],
    date,
    note: routine.task === "other" ? (routine.label ?? "") : "",
    ...own,
  });
  return { careId };
}

/** Deshace lo que creó `doRoutine` (la siembra o el registro, devolviendo el stock). */
export async function undoRoutine(actor: Actor | null, done: { careId?: string; lotId?: string }) {
  if (done.careId) await removeCare(actor, done.careId);
  if (done.lotId) await removePlant(actor, done.lotId);
}

/** Alta de un insumo. Con `stock`, también lo guarda en Inventario para llevar cuánto queda. */
export async function addSupply(
  actor: Actor | null,
  product: Product,
  stock?: { containerId: string; item: NewInventoryItem },
  editId?: string,
) {
  checkProduct(product);
  const inventoryId = stock ? await createInventoryItem(actor, stock.containerId, stock.item) : product.inventoryId;
  return addGardenRecord(actor, { ...product, ...(inventoryId ? { inventoryId } : {}) }, undefined, editId);
}
