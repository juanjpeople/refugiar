import "fake-indexeddb/auto";
import assert from "node:assert/strict";
import { after, test } from "node:test";
import { db } from "@/lib/db";
import { setSyncLink } from "@/lib/sync/middleware";
import { resolveScope } from "@/lib/sync/scope";
import { isAllowed } from "@/lib/sync/policy";
import type { Change } from "@/lib/sync/merge";
import { addGardenRecord, advanceStage } from "./service";
import { helperAllowed } from "./helper-policy";
import { neighbours } from "./reference";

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
