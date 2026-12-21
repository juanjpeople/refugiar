import "fake-indexeddb/auto";
import assert from "node:assert/strict";
import { after, test } from "node:test";
import { db } from "@/lib/db";
import { setSyncLink } from "@/lib/sync/middleware";
import { resolveScope } from "@/lib/sync/scope";
import { isAllowed } from "@/lib/sync/policy";
import type { Change } from "@/lib/sync/merge";
import { formatReadableDose, rowData, type Bed, type GardenRow, type Routine } from "./domain";
import {
  addGardenRecord,
  addPlace,
  addPlant,
  addSupply,
  changeStage,
  doRoutine,
  movePlant,
  removeCare,
  recordGroup,
  undoGroup,
  removePlace,
  snoozeRoutine,
  undoRoutine,
} from "./service";
import { helperAllowed } from "./helper-policy";
import { relevantLotHistory } from "./reference";
import { nextDue } from "./schedule";

const adult = { id: "a", name: "Flor", role: "adult" } as const;
const child = { id: "c", name: "Luca", role: "kid" } as const;
after(() => {
  setSyncLink(null);
  db.close();
});

test("cantero, dosis por superficie y carencia histórica tras editar el producto", async () => {
  setSyncLink({ householdId: "home", userId: "adult-account", deviceId: "phone" });
  const rect = { x: 0, y: 0, width: 100, length: 200 };
  const bed = await addGardenRecord(adult, { kind: "bed", name: "Norte", soil: "Tierra", sun: 6, ...rect });
  const lot = await addGardenRecord(adult, {
    kind: "lot",
    species: "Rabanito",
    variety: "",
    parent: bed,
    date: "2026-11-01",
    days: 32,
    group: "root",
    stage: "seed",
    soil: "",
    ...rect,
  });
  const product = {
    kind: "product",
    name: "Producto de prueba",
    crop: "Rabanito",
    rate: 3,
    unit: "g/m²",
    waitDays: 4,
    instructions: "Etiqueta ficticia",
  } as const;
  const productId = await addGardenRecord(adult, product);
  const treatment = await addGardenRecord(adult, {
    kind: "care",
    parent: bed,
    action: "apply",
    date: "2026-11-15",
    productId,
    basis: 2,
    note: "",
  });
  const saved = await db.garden.get(treatment);
  assert.equal(saved?.kind === "care" && saved.dose, "6 g");
  await addGardenRecord(adult, { ...product, rate: 10, waitDays: 0 }, undefined, productId);
  const pick = {
    kind: "care",
    parent: lot,
    action: "pick",
    date: "2026-11-18",
    grams: 250,
    note: "",
  } as const;
  // La carencia avisa en el formulario, pero no impide anotar lo que ya se cosechó.
  await addGardenRecord(adult, pick);
  await addGardenRecord(adult, { ...pick, date: "2026-11-19" });
  await changeStage(adult, lot, "finished", "2026-11-21");
  const next = await addGardenRecord(adult, {
    kind: "lot",
    species: "Lechuga",
    variety: "",
    parent: bed,
    date: "2026-11-25",
    days: 65,
    group: "leaf",
    stage: "seedling",
    soil: "",
    ...rect,
  });
  const water = { kind: "care", parent: next, action: "water", date: "2026-11-26", note: "" } as const;
  await assert.rejects(addGardenRecord(child, water), { key: "errors.permission" });
  await db.garden.put({
    kind: "grant",
    id: "grant:c",
    memberId: "c",
    enabled: true,
    createdAt: 0,
    createdBy: "admin",
  });
  await addGardenRecord(child, water);
  await assert.rejects(addGardenRecord(child, pick), { key: "errors.permission" });
  assert.equal(await resolveScope("garden", { id: lot }, async () => undefined), "family");
  assert.equal((await db.syncRecords.get("garden|" + lot))?.pending, 1);
});

test("una concesión infantil permite altas propias y confirmaciones de foto", () => {
  const put: Change = {
    t: "garden",
    id: "event",
    k: "put",
    full: true,
    f: {
      kind: "care",
      action: "water",
      date: "2026-11-29",
      note: "",
      createdBy: "child",
      createdAt: 1,
      parent: "lot",
    },
  };
  assert.equal(helperAllowed(put, undefined, "account", "child"), true);
  assert.equal(helperAllowed(put, { id: "event" }, "account", "child"), false);
  assert.equal(helperAllowed(put, undefined, "account", "other"), false);
  assert.equal(helperAllowed({ ...put, id: "grant:child" }, undefined, "account", "child"), false);
  assert.equal(helperAllowed({ ...put, f: { ...put.f, grams: 2 } }, undefined, "account", "child"), false);
  assert.equal(isAllowed({ role: "adult", userId: "a" }, { ...put, id: "grant:c" }, undefined), false);
  const existing = { id: "photo", ownerType: "garden", gardener: "account", createdBy: "child" };
  const confirm: Change = { id: "photo", t: "photos", k: "put", f: { uploaded: true, ownerType: "garden" } };
  assert.equal(helperAllowed(confirm, existing, "account", "child"), true);
  assert.equal(
    helperAllowed({ ...confirm, f: { uploaded: true, ownerType: "recipe" } }, existing, "account", "child"),
    false,
  );
});

test("césped, fertilizante por m², reproducción, trasplante y filtro de bitácora", async () => {
  const lawnId = await addGardenRecord(adult, {
    kind: "bed",
    areaType: "lawn",
    name: "Patio trasero",
    soil: "Franco",
    sun: 7,
    x: 500,
    y: 0,
    width: 600,
    length: 800,
  });
  const mowId = await addGardenRecord(adult, {
    kind: "care",
    parent: lawnId,
    action: "mow",
    date: "2026-11-10",
    cutHeightCm: 5.5,
    note: "Regla del tercio",
  });
  const mowRow = await db.garden.get(mowId);
  assert.equal(mowRow?.kind === "care" && mowRow.cutHeightCm, 5.5);

  const turfFertId = await addGardenRecord(adult, {
    kind: "product",
    name: "Fertilizante césped",
    crop: "Césped",
    rate: 25,
    unit: "g/m²",
    waitDays: 0,
    instructions: "Regar luego de aplicar",
  });
  const fertAppId = await addGardenRecord(adult, {
    kind: "care",
    parent: lawnId,
    action: "apply",
    date: "2026-11-11",
    productId: turfFertId,
    basis: 48,
    note: "",
  });
  const fertRow = await db.garden.get(fertAppId);
  assert.equal(fertRow?.kind === "care" && fertRow.dose, "1200 g");
  assert.equal(formatReadableDose(25, 48, "g/m²", "en-US"), "1,200 g (1.2 kg)");

  const bedId = await addGardenRecord(adult, {
    kind: "bed",
    areaType: "bed",
    name: "Cantero tomates",
    soil: "Compost",
    sun: 8,
    x: 1200,
    y: 0,
    width: 100,
    length: 200,
  });
  await addGardenRecord(adult, {
    kind: "care",
    parent: bedId,
    action: "apply",
    date: "2026-10-01",
    product: "Previo",
    dose: "10 g",
    waitDays: 5,
    note: "",
  });
  const tomatoId = await addGardenRecord(adult, {
    kind: "lot",
    parent: bedId,
    species: "Tomate",
    variety: "Platense",
    date: "2026-11-01",
    days: 75,
    stage: "seedling",
    group: "fruit",
    propagation: "nurserySeed",
    plantCount: 8,
    notes: "Bandeja de almácigo",
    soil: "",
    x: 0,
    y: 0,
    width: 100,
    length: 100,
  });
  await changeStage(adult, tomatoId, "growth", "2026-11-15", { markTransplant: true });
  let tomatoRow = await db.garden.get(tomatoId);
  assert.equal(tomatoRow?.kind === "lot" && tomatoRow.transplant, "2026-11-15");
  assert.equal(tomatoRow?.kind === "lot" && tomatoRow.propagation, "nurserySeed");
  assert.equal(tomatoRow?.kind === "lot" && tomatoRow.plantCount, 8);

  // Trasplantar en el mismo lugar solo anota la fecha.
  await movePlant(adult, tomatoId, { placeId: bedId, date: "2026-11-16" });
  tomatoRow = await db.garden.get(tomatoId);
  assert.equal(tomatoRow?.kind === "lot" && tomatoRow.transplant, "2026-11-16");

  const all = await db.garden.toArray();
  const bedRow = all.find((r): r is GardenRow<Bed> => r.kind === "bed" && r.id === bedId);
  const filtered = relevantLotHistory(all, bedRow, tomatoRow?.kind === "lot" ? tomatoRow : undefined);
  assert.equal(filtered.some((e) => e.product === "Previo"), false);
});

test("siembra continua: cada cuánto, meses, posponer y semillas del sobre", async () => {
  const placeId = await addPlace(adult, { name: "Cajón de rabanitos", areaType: "planter" });
  const packet = await addGardenRecord(adult, {
    kind: "packet",
    species: "Rabanito",
    variety: "",
    origin: "Vivero",
    year: 2026,
    count: 10,
  });
  const { routineId } = await addPlant(adult, {
    species: "Rabanito",
    date: "2026-11-01",
    placeId,
    lifecycle: "seasonal",
    packet,
    used: 4,
    succession: { every: 15, months: [9, 10, 11, 12, 1, 2, 3] },
  });
  assert.ok(routineId);
  let rows = await db.garden.toArray();
  const routine = rows.find((r): r is GardenRow<Routine> => r.kind === "routine" && r.id === routineId)!;
  assert.equal(routine.seeds, 4);
  assert.deepEqual(nextDue(routine, rows, "2026-11-10"), { due: "2026-11-16", inDays: 6, last: "2026-11-01" });
  // Fuera de sus meses, la próxima tanda pasa al primer mes activo.
  assert.equal(nextDue({ ...routine, months: [9] }, rows, "2026-11-10").due, "2027-09-01");

  await snoozeRoutine(adult, routineId, "2026-11-20");
  rows = await db.garden.toArray();
  const snoozed = rows.find((r): r is GardenRow<Routine> => r.kind === "routine" && r.id === routineId)!;
  assert.equal(nextDue(snoozed, rows, "2026-11-16").due, "2026-11-20");

  const done = await doRoutine(adult, routineId, "2026-11-20");
  rows = await db.garden.toArray();
  const batch = rows.find((r) => r.id === done.lotId);
  assert.equal(batch?.kind === "lot" && batch.routineId, routineId);
  assert.equal(batch?.kind === "lot" && batch.used, 4);
  assert.equal(nextDue(snoozed, rows, "2026-11-20").due, "2026-12-05");
  // Quedan 2 semillas: la tercera tanda no alcanza.
  await assert.rejects(doRoutine(adult, routineId, "2026-12-05"), { key: "garden.packetShort" });
  await undoRoutine(adult, done);
  assert.equal(await db.garden.get(done.lotId!), undefined);
  // Un lugar con plantas no se borra.
  await assert.rejects(removePlace(adult, placeId), { key: "garden.placeNotEmpty" });
});

test("insumo con stock: la aplicación descuenta, corregir y borrar devuelven", async () => {
  await db.containers.put({
    id: "shed",
    spaceId: "patio",
    name: "Galpón",
    kind: "box",
    code: "GALP",
    createdAt: 0,
    updatedAt: 0,
  } as never);
  const productId = await addSupply(
    adult,
    { kind: "product", name: "Humus", category: "fertilizer", rate: 100, unit: "g/m²" },
    { containerId: "shed", item: { name: "Humus", quantity: 2, unit: "kg", minThreshold: 0 } },
  );
  const product = await db.garden.get(productId);
  const itemId = product?.kind === "product" ? product.inventoryId : undefined;
  assert.ok(itemId);
  const lawn = await addGardenRecord(adult, {
    kind: "bed",
    areaType: "lawn",
    name: "Césped chico",
    soil: "",
    sun: 0,
    x: 0,
    y: 0,
    width: 200,
    length: 100,
  });
  const routineId = await addGardenRecord(adult, { kind: "routine", parent: lawn, task: "fertilize", every: 30, productId });
  // 100 g/m² en 2 m²: 200 g salen del stock.
  const done = await doRoutine(adult, routineId, "2026-11-20");
  assert.equal((await db.inventory.get(itemId))?.quantity, 1.8);
  const care = await db.garden.get(done.careId!);
  assert.equal(care?.kind === "care" && care.stockTaken, 0.2);
  assert.ok(care?.kind === "care");
  const data = rowData(care);
  await addGardenRecord(adult, { ...data, spent: 500, spentUnit: "gr", basis: undefined }, undefined, care.id);
  assert.equal((await db.inventory.get(itemId))?.quantity, 1.5);
  await assert.rejects(
    addGardenRecord(adult, { ...data, spent: 1, spentUnit: "litros", basis: undefined }, undefined, care.id),
    { key: "garden.stockUnit" },
  );
  assert.equal((await db.inventory.get(itemId))?.quantity, 1.5);
  await removeCare(adult, care.id);
  assert.equal((await db.inventory.get(itemId))?.quantity, 2);
  const other = await addPlace(adult, { name: "Otro sector", areaType: "lawn" });
  const apply = { kind: "care", action: "apply", productId, date: "2026-11-20", note: "", spent: 200, spentUnit: "gr" } as const;
  await assert.rejects(recordGroup(adult, [lawn, "missing-target"], apply));
  assert.equal((await db.inventory.get(itemId))?.quantity, 2);
  const group = await recordGroup(adult, [lawn, other, lawn], apply);
  assert.equal((await db.inventory.get(itemId))?.quantity, 1.6);
  await undoGroup(adult, group);
  assert.equal((await db.inventory.get(itemId))?.quantity, 2);
});

test("repartir plantines del almácigo en macetas", async () => {
  const { placeId: tray, lotId } = await addPlant(adult, {
    species: "Tomate",
    date: "2026-09-01",
    newPlace: { name: "Almácigo", areaType: "tray" },
    lifecycle: "seasonal",
    propagation: "nurserySeed",
    plantCount: 12,
  });
  const split = await movePlant(adult, lotId, { newPlace: { name: "Maceta 1", areaType: "pot" }, count: 3, date: "2026-10-01" });
  const moved = await db.garden.get(split.lotId);
  const rest = await db.garden.get(lotId);
  assert.ok(moved?.kind === "lot" && rest?.kind === "lot");
  assert.equal(moved.plantCount, 3);
  assert.equal(moved.from, lotId);
  assert.equal(moved.parent, split.placeId);
  assert.equal(moved.stage, "seedling");
  assert.equal(rest.plantCount, 9);
  assert.equal(rest.parent, tray);
  const log = (await db.garden.where("parent").equals(split.lotId).toArray()).find((r) => r.kind === "care");
  assert.equal(log?.kind === "care" && log.action, "move");
  assert.equal(log?.kind === "care" && log.fromPlace, tray);
  // Todos los que quedan: la planta entera cambia de lugar.
  const all = await movePlant(adult, lotId, { placeId: split.placeId, date: "2026-10-02" });
  assert.equal(all.lotId, lotId);
  const after = await db.garden.get(lotId);
  assert.equal(after?.kind === "lot" && after.parent, split.placeId);
  assert.equal(after?.kind === "lot" && after.transplant, "2026-10-02");
});

test("regar un espacio incluye sus macetas una vez, actualiza rutinas y se deshace en conjunto", async () => {
  const balcony = await addPlace(adult, { name: "Balcón", areaType: "planter" });
  const pot = await addPlace(adult, { name: "Maceta", areaType: "pot", within: balcony });
  const date = "2026-12-01";
  const { lotId } = await addPlant(adult, { species: "Menta", placeId: pot, lifecycle: "perennial", date });
  const care = { kind: "care", date, action: "water", note: "" } as const;
  const ids = await recordGroup(adult, [balcony, pot, pot, lotId], care);
  assert.equal(ids.length, 2);
  const routineId = await addGardenRecord(adult, { kind: "routine", task: "water", every: 3, parent: lotId });
  const routine = await db.garden.get(routineId);
  assert.ok(routine?.kind === "routine");
  assert.equal(nextDue(routine, await db.garden.toArray(), date).inDays, 3);
  await undoGroup(adult, ids);
  assert.equal(nextDue(routine, await db.garden.toArray(), date).inDays, 0);
  await assert.rejects(recordGroup(adult, [pot, "missing-target"], care));
  assert.equal(await db.garden.where("parent").equals(pot).filter((r) => r.kind === "care").count(), 0);
  await db.garden.put({ kind: "grant", id: "grant:c", memberId: child.id, enabled: true, createdAt: 0, createdBy: adult.id });
  assert.equal((await recordGroup(child, [pot, lotId], care)).length, 1);
  assert.equal(nextDue(routine, await db.garden.toArray(), date).inDays, 3);
});
