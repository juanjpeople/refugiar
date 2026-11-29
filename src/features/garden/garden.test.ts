import "fake-indexeddb/auto";
import assert from "node:assert/strict";
import { after, test } from "node:test";
import { db } from "@/lib/db";
import { setSyncLink } from "@/lib/sync/middleware";
import { resolveScope } from "@/lib/sync/scope";
import { isAllowed } from "@/lib/sync/policy";
import type { Change } from "@/lib/sync/merge";
import { formatReadableDose, type Bed, type GardenRow } from "./domain";
import { addGardenRecord, advanceStage, recordTransplant } from "./service";
import { helperAllowed } from "./helper-policy";
import { neighbours, relevantLotHistory } from "./reference";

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
  await assert.rejects(addGardenRecord(adult, pick), { key: "garden.wait" });
  await addGardenRecord(adult, { ...pick, date: "2026-11-19" });
  await advanceStage(adult, lot, "finished", "2026-11-21");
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
  assert.equal(neighbours(rect, { ...rect, x: 100 }), true);
  assert.equal(neighbours(rect, { ...rect, x: 100, y: 200 }), false);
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
  await advanceStage(adult, tomatoId, "growth", "2026-11-15", { markTransplant: true });
  let tomatoRow = await db.garden.get(tomatoId);
  assert.equal(tomatoRow?.kind === "lot" && tomatoRow.transplant, "2026-11-15");
  assert.equal(tomatoRow?.kind === "lot" && tomatoRow.propagation, "nurserySeed");
  assert.equal(tomatoRow?.kind === "lot" && tomatoRow.plantCount, 8);

  await recordTransplant(adult, tomatoId, "2026-11-16");
  tomatoRow = await db.garden.get(tomatoId);
  assert.equal(tomatoRow?.kind === "lot" && tomatoRow.transplant, "2026-11-16");

  const all = await db.garden.toArray();
  const bedRow = all.find((r): r is GardenRow<Bed> => r.kind === "bed" && r.id === bedId);
  const filtered = relevantLotHistory(all, bedRow, tomatoRow?.kind === "lot" ? tomatoRow : undefined);
  assert.equal(filtered.some((e) => e.product === "Previo"), false);
});
