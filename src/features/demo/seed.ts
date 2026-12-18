import previousProjects from "./projects-previous.json" with { type: "json" };
import type { Transaction } from "dexie";
import type { InventoryItem } from "@/features/inventory/domain";
import fixture from "./house.json" with { type: "json" };
import { demoSchool } from "./school";
import { demoPet } from "./pets";
import { demoEmergency } from "./emergency";
import { demoMeals } from "./meals";
import { demoGarden, GARDEN_BOX } from "./garden";
import previousRecipes from "./recipes-previous.json" with { type: "json" };
import type { Recipe } from "@/features/recipes/domain";

/** Datos públicos y ficticios. No se consulta una cuenta ni se descarga contenido remoto. */
export function demoData(now = Date.now()) {
  const data = structuredClone(fixture);
  const offset = now - Date.parse(data.exportedAt);
  for (const rows of Object.values(data.tables)) for (const row of rows) {
    const record = row as Record<string, unknown>;
    for (const field of ["createdAt", "updatedAt", "at", "start", "end", "boughtAt"]) {
      if (typeof record[field] === "number") record[field] += offset;
    }
  }
  data.exportedAt = new Date(now).toISOString();
  return data;
}

export function decodeDemoRows(rows: object[]) {
  return rows.map(row => Object.fromEntries(Object.entries(row).map(([key, value]) => {
    if (value && typeof value === "object" && "$blob" in value && "type" in value) {
      const encoded = value as { $blob: string; type: string };
      const bytes = Uint8Array.from(atob(encoded.$blob), char => char.charCodeAt(0));
      return [key, new Blob([bytes], { type: encoded.type })];
    }
    return [key, value];
  })));
}

/** Add missing examples only; retain existing rows and user edits. */
export async function populateDemo(tx: Transaction) {
  for (const [name, rows] of Object.entries(demoData().tables)) {
    const table = tx.table(name);
    const decoded = decodeDemoRows(rows);
    const existing = new Set(await table.toCollection().primaryKeys());
    const missing = decoded.filter(row => !existing.has(row.id));
    if (missing.length) await table.bulkAdd(missing);
  }
  await addDemoSchool(tx);
  await addDemoPets(tx);
  await addDemoMeals(tx);
  await addDemoEmergency(tx);
  await addDemoGarden(tx);
}

/**
 * Huerta de ejemplo (lugares, plantas, rutinas, insumos con stock y bitácora con fotos). Solo suma
 * lo que falta y no pisa lo que el visitante cambió. Sin la caja de jardinería, los insumos quedan
 * sin stock en vez de apuntar a cosas que no existen.
 */
export async function addDemoGarden(tx: Transaction, now = Date.now()) {
  const { garden, inventory, photos } = demoGarden(now);
  const missing = async <T extends { id: string }>(name: string, rows: T[]) => {
    const existing = new Set(await tx.table(name).toCollection().primaryKeys());
    return rows.filter((row) => !existing.has(row.id));
  };
  const box = await tx.table("containers").get(GARDEN_BOX);
  if (box) await tx.table("inventory").bulkAdd(await missing("inventory", inventory));
  const stock = new Set(await tx.table("inventory").toCollection().primaryKeys());
  const rows = garden.map((row) =>
    row.kind === "product" && row.inventoryId && !stock.has(row.inventoryId) ? { ...row, inventoryId: undefined } : row,
  );
  await tx.table("garden").bulkAdd(await missing("garden", rows));
  // Portadas nuevas de la demo para lugares que ya estaban, si el visitante no eligió otra.
  for (const row of rows)
    if ((row.kind === "bed" || row.kind === "lot") && row.cover) {
      const current = await tx.table("garden").get(row.id);
      if (current && !current.cover) await tx.table("garden").update(row.id, { cover: row.cover });
    }
  await tx.table("photos").bulkAdd(decodeDemoRows(await missing("photos", photos)));
}

/** Emergencias de ejemplo (contactos, fichas, plan, lugares, radio y llaves). Solo suma lo que falta. */
export async function addDemoEmergency(tx: Transaction) {
  const table = tx.table("houseSettings");
  const rows = demoEmergency();
  const existing = new Set(await table.toCollection().primaryKeys());
  const missing = rows.filter((row) => !existing.has(row.id));
  if (missing.length) await table.bulkAdd(missing);
}

/** Escuela de ejemplo (fichas, materias y la agenda de Inicio). Solo suma lo que falta. */
export async function addDemoSchool(tx: Transaction) {
  const { profiles, events, calendar } = demoSchool();
  for (const [name, rows] of [["houseSettings", [calendar, ...profiles]], ["events", events]] as const) {
    const table = tx.table(name);
    const existing = new Set(await table.toCollection().primaryKeys());
    const missing = rows.filter((row) => !existing.has(row.id));
    if (missing.length) await table.bulkAdd(missing);
  }
}


/** Mascota de ejemplo (ficha, vacunas y medicación). Solo suma si falta. */
export async function addDemoPets(tx: Transaction) {
  const pet = demoPet();
  const table = tx.table("houseSettings");
  if (!await table.get(pet.id)) {
    await table.add(pet);
  }
}

/** Comidas planificadas de ejemplo en el calendario de la semana. Solo suma lo que falta. */
export async function addDemoMeals(tx: Transaction) {
  const events = demoMeals();
  const table = tx.table("events");
  const existing = new Set(await table.toCollection().primaryKeys());
  const missing = events.filter((row) => !existing.has(row.id));
  if (missing.length) await table.bulkAdd(missing);
}

export async function backfillDemoTools(tx: Transaction) {
  const tools = new Map(fixture.tables.inventory.filter(row => "reusable" in row && row.reusable === true).map(row => [row.id, row.name]));
  await tx.table<InventoryItem>("inventory").toCollection().modify(item => {
    if (item.reusable === undefined && tools.get(item.id) === item.name) {
      item.reusable = true;
      item.autoSuggest ??= false;
    }
  });
}

/** v16: only unchanged demo recipes; personal houses and edits are never overwritten. */
export async function upgradeDemoCooking(tx: Transaction) {
  const data = demoData();
  const containers = new Set(await tx.table("containers").toCollection().primaryKeys());
  // Only the new sample products, not things a visitor previously removed.
  for (const row of data.tables.inventory.slice(84)) {
    if (containers.has(row.containerId) && !await tx.table("inventory").get(row.id)) await tx.table("inventory").add(row);
  }
  const inventory = new Set(await tx.table("inventory").toCollection().primaryKeys());
  for (const row of data.tables.recipes) {
    const current = await tx.table<Recipe>("recipes").get(row.id);
    const previous = previousRecipes[row.id as keyof typeof previousRecipes];
    if (!current || !previous || current.stepSeconds !== undefined) continue;
    if (Object.entries(previous).some(([key, value]) => JSON.stringify(current[key as keyof Recipe]) !== JSON.stringify(value))) continue;
    if (row.ingredients.some(ingredient => "itemId" in ingredient && !inventory.has(ingredient.itemId))) continue;
    await tx.table("recipes").update(row.id, { steps: row.steps, stepSeconds: row.stepSeconds, ingredients: row.ingredients, updatedAt: Date.now() });
  }
  const purchase = data.tables.shoppingList.find(row => row.id === "demo-bought-flour");
  if (purchase && await tx.table("shoppingLists").get(purchase.listId) && !await tx.table("shoppingList").get(purchase.id)) await tx.table("shoppingList").add(purchase);
  for (const event of data.tables.events.filter(event => event.id.startsWith("demo-meal-"))) {
    if ("meal" in event && event.meal && await tx.table("recipes").get(event.meal.recipeId) && !await tx.table("events").get(event.id)) await tx.table("events").add(event);
  }
}

/** Replace only legacy fixture projects in isolated demo databases; real homes never call this. */
export async function upgradeDemoProjects(tx: Transaction) {
 const previous = previousProjects;
 const oldIds = new Set<string>();
 for (const row of previous.projects) {
  const current = await tx.table("projects").get(row.id);
  if (current?.name === row.name) { oldIds.add(row.id); await tx.table("projects").delete(row.id); }
 }
 for (const row of previous.lists) {
  if (!oldIds.has(row.projectId)) continue;
  const current = await tx.table("shoppingLists").get(row.id);
  if (current?.name === row.name) {
   await tx.table("shoppingList").where("listId").equals(row.id).delete();
   await tx.table("shoppingLists").delete(row.id);
  } else if (current) await tx.table("shoppingLists").update(row.id, { projectId: undefined });
 }
 const data=demoData().tables;
 const projectIds=new Set(data.projects.map(row=>row.id));
 for (const [name,rows] of [["inventory",data.inventory.slice(95)],["projects",data.projects],["shoppingLists",data.shoppingLists.filter(row=>"projectId" in row&&projectIds.has(row.projectId ?? ""))],["shoppingList",data.shoppingList.filter(row=>data.shoppingLists.some(list=>"projectId" in list&&projectIds.has(list.projectId ?? "")&&list.id===row.listId))],["photos",data.photos.filter(row=>row.ownerType==="project")]] as const) {
  for(const row of decodeDemoRows(rows)) if(!await tx.table(name).get(row.id))await tx.table(name).add(row);
 }
}
