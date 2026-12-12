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
import {
  areaTypes,
  doseUnits,
  groups,
  harvestDate,
  overlaps,
  propagations,
  stages,
  validRectangle,
  type GardenData,
  type GardenRow,
  type Stage,
} from "./domain";

function invalid(): never {
  throw new ValidationError("garden.invalid");
}
function dateValid(date: string) {
  return (
    /^\d{4}-\d{2}-\d{2}$/.test(date) && Number.isFinite(Date.parse(date)) && harvestDate(date, 0) === date
  );
}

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

export async function addGardenRecord(actor: Actor | null, data: GardenData, file?: File, editId?: string) {
  if (!actor || data.kind === "grant" || data.kind === "stageChange")
    throw new PermissionError("garden.manage");
  const child = actor.role === "kid";
  if (!child) assertCan(actor, "garden.manage");
  if (child && (data.kind !== "care" || !["water", "photo"].includes(data.action)))
    throw new PermissionError("garden.manage");
  const id = editId ?? createId();
  const photo = file ? await preparePhoto(file) : undefined;
  return db.transaction("rw", db.garden, db.photos, db.members, async () => {
    const original = editId ? await db.garden.get(editId) : undefined;
    if (
      editId &&
      (child ||
        !original ||
        original.kind !== data.kind ||
        !["product", "article", "field", "bed", "lot", "packet", "preparation", "window"].includes(data.kind))
    )
      invalid();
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
    if (data.kind === "article" || data.kind === "product") {
      if (!data.name.trim() || (data.article && !/^https:\/\/[^\s]+$/i.test(data.article))) invalid();
      if (
        data.kind === "product" &&
        (!Number.isFinite(data.rate) ||
          data.rate <= 0 ||
          !doseUnits.includes(data.unit) ||
          !Number.isInteger(data.waitDays) ||
          data.waitDays < 0 ||
          !data.crop.trim())
      )
        invalid();
    }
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
      if (!data.name.trim() || !validRectangle(data) || !(data.sun >= 0 && data.sun <= 24)) invalid();
      if (editId) {
        const rect = data;
        const children = await db.garden.where("parent").equals(id).toArray();
        if (
          children.some(
            (r) =>
              r.kind === "lot" &&
              r.stage !== "finished" &&
              !r.loose &&
              (r.x + r.width > rect.width || r.y + r.length > rect.length),
          )
        )
          invalid();
      }
      const beds = await db.garden.where("kind").equals("bed").toArray();
      const rect = data;
      if (beds.some((b) => b.kind === "bed" && b.id !== id && overlaps(rect, b)))
        throw new ValidationError("garden.overlap");
      if (editId) {
        // Las siembras sin ubicar siguen ocupando todo el sector cuando cambian sus medidas.
        const loose = await db.garden.where("parent").equals(id).toArray();
        for (const r of loose)
          if (r.kind === "lot" && r.loose && (r.width !== rect.width || r.length !== rect.length))
            await db.garden.put({ ...r, x: 0, y: 0, width: rect.width, length: rect.length });
      }
    }
    if (data.kind === "lot") {
      if (original?.kind === "lot") {
        // La ocupación física se conserva para que una corrección de la ficha no reescriba el rendimiento.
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
        data = {
          ...original,
          date: newDate,
          species: data.species,
          variety: data.variety,
          group: data.group,
          transplant: data.transplant,
          days: data.days,
          propagation: data.propagation,
          plantCount: data.plantCount,
          notes: data.notes,
          // Una siembra sin ubicar puede pasar al croquis desde la edición.
          ...(original.loose && data.loose === false
            ? { x: data.x, y: data.y, width: data.width, length: data.length, loose: undefined }
            : {}),
        };
      }
      const bed = await db.garden.get(data.parent);
      if (bed?.kind === "bed" && data.loose)
        data = { ...data, loose: true, x: 0, y: 0, width: bed.width, length: bed.length };
      if (
        bed?.kind !== "bed" ||
        !data.species.trim() ||
        !groups.includes(data.group) ||
        (data.propagation !== undefined && !propagations.includes(data.propagation)) ||
        (data.plantCount !== undefined && (!Number.isSafeInteger(data.plantCount) || data.plantCount <= 0)) ||
        !dateValid(data.date) ||
        !validRectangle(data) ||
        data.x + data.width > bed.width ||
        data.y + data.length > bed.length ||
        !(data.days > 0)
      )
        invalid();
      if (data.transplant && (!dateValid(data.transplant) || data.transplant < data.date)) invalid();
      const siblings = await db.garden.where("parent").equals(bed.id).toArray();
      const rect = data;
      if (
        siblings.some(
          (s) =>
            s.kind === "lot" &&
            s.id !== id &&
            !rect.loose &&
            !s.loose &&
            (!s.finishedOn || s.finishedOn > rect.date) &&
            (!rect.finishedOn || rect.finishedOn > s.date) &&
            overlaps(s, rect),
        )
      )
        throw new ValidationError("garden.overlap");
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
        if (used + data.used > packet.count) invalid();
      }
    }
    if (data.kind === "care") {
      const lot = await db.garden.get(data.parent);
      if (!lot || (lot.kind !== "lot" && lot.kind !== "bed") || !dateValid(data.date)) invalid();
      if (lot.kind === "lot" && data.date < lot.date) invalid();
      if (
        data.cutHeightCm !== undefined &&
        (!Number.isFinite(data.cutHeightCm) || data.cutHeightCm <= 0 || data.cutHeightCm > 50)
      )
        invalid();
      if (
        data.volumeLiters !== undefined &&
        (!Number.isFinite(data.volumeLiters) || data.volumeLiters <= 0 || data.volumeLiters > 100000)
      )
        invalid();
      if (lot.kind === "bed") {
        if (child) throw new PermissionError("garden.manage");
        if (data.action === "pick" || data.action === "taste") invalid();
        const date = data.date;
        const crops = await db.garden.where("parent").equals(lot.id).toArray();
        data = {
          ...data,
          affectedLots: crops
            .filter((r) => r.kind === "lot" && r.date <= date && (!r.finishedOn || r.finishedOn >= date))
            .map((r) => r.id),
        };
      }
      if (data.action === "apply" && data.productId) {
        const product = await db.garden.get(data.productId);
        if (product?.kind !== "product" || !data.basis || !Number.isFinite(data.basis) || data.basis <= 0)
          invalid();
        data = {
          ...data,
          product: product.name,
          rate: product.rate,
          unit: product.unit,
          waitDays: product.waitDays,
          dose: Number((product.rate * data.basis).toFixed(4)) + " " + product.unit.split("/")[0],
        };
      }
      if (
        data.action === "apply" &&
        (!data.product?.trim() ||
          !data.dose?.trim() ||
          !Number.isInteger(data.waitDays) ||
          data.waitDays! < 0)
      )
        invalid();
      if (data.action === "pick") {
        if (!(Number(data.grams) > 0 || Number(data.units) > 0)) invalid();
        if (lot.kind !== "lot") invalid();
        const history = await db.garden.where("parent").anyOf(lot.id, lot.parent).toArray();
        const date = data.date;
        if (
          history.some(
            (e) =>
              e.kind === "care" &&
              e.action === "apply" &&
              (e.parent === lot.id || e.affectedLots?.includes(lot.id)) &&
              e.date <= date &&
              harvestDate(e.date, e.waitDays ?? 0) > date,
          )
        )
          throw new ValidationError("garden.wait");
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
      if (data.action === "photo") {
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

export async function advanceStage(
  actor: Actor | null,
  id: string,
  stage: Stage,
  date = dayjs().format("YYYY-MM-DD"),
  options?: { markTransplant?: boolean },
) {
  assertCan(actor, "garden.manage");
  await db.transaction("rw", db.garden, async () => {
    const lot = await db.garden.get(id);
    if (lot?.kind !== "lot" || stages.indexOf(stage) <= stages.indexOf(lot.stage)) invalid();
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
      ...lot,
      stage,
      ...(options?.markTransplant ? { transplant: date } : {}),
      ...(stage === "finished" ? { finishedOn: date } : {}),
    });
  });
}

export async function recordTransplant(
  actor: Actor | null,
  id: string,
  date = dayjs().format("YYYY-MM-DD"),
) {
  assertCan(actor, "garden.manage");
  await db.transaction("rw", db.garden, async () => {
    const lot = await db.garden.get(id);
    if (lot?.kind !== "lot" || !dateValid(date) || date < lot.date) invalid();
    await db.garden.put({
      ...lot,
      transplant: date,
    });
  });
}

export async function removeCare(actor: Actor | null, id: string) {
  assertCan(actor, "garden.manage");
  await db.transaction("rw", db.garden, db.photos, db.photoDeletes, async () => {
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
    await db.garden.delete(id);
  });
}

/** Medidas aproximadas para un lugar creado al anotar una siembra; se corrigen cuando se quiera. */
export const QUICK_PLACE_SIZE: Record<"pot" | "bed" | "orchard", { width: number; length: number }> = {
  pot: { width: 40, length: 40 },
  bed: { width: 100, length: 200 },
  orchard: { width: 200, length: 300 },
};

export interface QuickSowInput {
  species: string;
  date: string;
  placeId?: string;
  newPlace?: { name: string; areaType: keyof typeof QUICK_PLACE_SIZE };
  group: (typeof groups)[number];
  days: number;
  propagation?: (typeof propagations)[number];
  plantCount?: number;
  packet?: string;
  used?: number;
  notes?: string;
}

/**
 * Anota una siembra en un paso: qué, cuándo y dónde. Si el lugar es nuevo lo crea con medidas
 * aproximadas. La siembra queda sin ubicar en el croquis, así no choca con otras del mismo lugar.
 */
export async function quickSow(actor: Actor | null, input: QuickSowInput) {
  if (!input.species.trim() || !dateValid(input.date) || (!input.placeId && !input.newPlace?.name.trim()))
    invalid();
  let parent = input.placeId;
  if (!parent && input.newPlace) {
    const size = QUICK_PLACE_SIZE[input.newPlace.areaType] ?? QUICK_PLACE_SIZE.bed;
    const beds = await db.garden.where("kind").equals("bed").toArray();
    const x = Math.max(0, ...beds.map((b) => (b.kind === "bed" ? b.x + b.width + 30 : 0)));
    parent = await addGardenRecord(actor, {
      kind: "bed",
      name: input.newPlace.name.trim(),
      areaType: input.newPlace.areaType,
      sun: 6,
      soil: "",
      x,
      y: 0,
      ...size,
    });
  }
  const seedling = input.propagation === "plug" || input.propagation === "cutting";
  const lotId = await addGardenRecord(actor, {
    kind: "lot",
    parent: parent!,
    species: input.species.trim(),
    variety: "",
    date: input.date,
    days: input.days,
    stage: seedling ? "seedling" : "seed",
    group: input.group,
    soil: "",
    loose: true,
    x: 0,
    y: 0,
    width: 1,
    length: 1,
    ...(input.propagation ? { propagation: input.propagation } : {}),
    ...(input.plantCount ? { plantCount: input.plantCount } : {}),
    ...(input.packet ? { packet: input.packet, used: input.used } : {}),
    ...(input.notes?.trim() ? { notes: input.notes.trim() } : {}),
  });
  return { bedId: parent!, lotId };
}
