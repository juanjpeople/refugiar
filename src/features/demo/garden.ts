import dayjs from "dayjs";
import type {
  Bed,
  Care,
  GardenData,
  GardenRow,
  Lot,
  Packet,
  Preparation,
  Product,
  Routine,
  Stage,
} from "@/features/garden/domain";
import type { InventoryItem } from "@/features/inventory/domain";
import photos from "./garden-photos.json" with { type: "json" };

/**
 * Huerta de ejemplo de la casa demo: macetas en el balcón, un cajón de rabanitos con siembra
 * continua, un cantero de tomates y lechugas, almácigos, césped y un limonero. Las fechas se
 * cuentan desde hoy, así siempre hay algo para hacer, algo por cosechar y una bitácora con fotos.
 * Las fotos son ilustraciones (ver `scripts/demo-garden-photos.mjs`).
 */

/** Caja "Semillas y jardinería" de la casa demo, donde se guardan los insumos. */
export const GARDEN_BOX = "81585f09-0753-4833-ae6d-ed2b008dcc96";
/** Cosas que ya estaban en esa caja y se usan como insumos. */
const SUBSTRATE = "88dedd8c-d947-4fa1-a01e-96f0406585cc";
const PERLITE = "dc5269d1-c0e6-43cb-86d2-910a0e41ed88";

const ADMIN = "profile-admin";
const MARINA = "profile-adult";
const LUCA = "profile-kid";
const ELENA = "5a258a45-7fa3-46c3-a6f5-c84d5a0ca545";
const TOMAS = "4fa276ae-dfbf-4c14-af72-e999e458dfa0";

const id = (name: string) => `demo-garden:${name}`;
const WARM = [9, 10, 11, 12, 1, 2, 3];

type PhotoName = keyof typeof photos;

export interface DemoGardenPhoto {
  id: string;
  ownerType: "garden";
  ownerId: string;
  blob: { $blob: string; type: string };
  thumb: { $blob: string; type: string };
  mime: string;
  width: number;
  height: number;
  createdBy: string;
  createdAt: number;
}

export function demoGarden(now = Date.now()) {
  const today = dayjs(now).startOf("day");
  const day = (offset: number) => today.add(offset, "day").format("YYYY-MM-DD");
  const at = (offset: number) => today.add(offset, "day").add(10, "hour").valueOf();
  const year = today.year();

  const rows: GardenRow[] = [];
  const photoRows: DemoGardenPhoto[] = [];
  const add = <D extends GardenData>(name: string, data: D, by = MARINA, offset = 0) => {
    const row = { ...data, id: name === "settings" || name.startsWith("grant:") ? name : id(name), createdBy: by, createdAt: at(offset) } as GardenRow<D>;
    rows.push(row);
    return row.id;
  };

  add("settings", { kind: "settings", region: "AMBA / Pampa húmeda" }, ADMIN, -400);
  add(`grant:${LUCA}`, { kind: "grant", memberId: LUCA, enabled: true }, ADMIN, -400);

  // Lugares: macetas adentro de un macetero, un cajón, un cantero, almácigo, césped y un frutal.
  const place = (name: string, data: Omit<Bed, "kind" | "x" | "y" | "width" | "length" | "sun" | "soil"> & Partial<Bed>, offset = -400) =>
    add(name, { kind: "bed", x: 0, y: 0, width: 0, length: 0, sun: 0, soil: "", ...data } as Bed, ADMIN, offset);
  const balcony = place("balcony", { name: "Macetero del balcón", areaType: "planter", width: 100, length: 30, sun: 6, soil: "Sustrato universal con perlita", notes: "Da al norte. En verano conviene regar a la tarde." });
  const basilPot = place("basil-pot", { name: "Maceta de albahaca", areaType: "pot", within: balcony, width: 25, length: 25 });
  const parsleyPot = place("parsley-pot", { name: "Maceta de perejil", areaType: "pot", within: balcony, width: 25, length: 25 });
  const rosemaryPot = place("rosemary-pot", { name: "Maceta del romero", areaType: "pot", within: balcony, width: 30, length: 30 });
  const radishBox = place("radish-box", { name: "Cajón de rabanitos", areaType: "planter", width: 60, length: 40, sun: 5, soil: "Tierra negra con humus", notes: "Siembra escalonada todo el año. En verano lo paso a media sombra." });
  const bed = place("bed", { name: "Cantero del fondo", areaType: "bed", width: 120, length: 300, sun: 8, soil: "Tierra negra, compost y humus" });
  const tray = place("tray", { name: "Almácigo de la ventana", areaType: "tray", sun: 4 });
  const bigPot = place("big-pot", { name: "Macetón del patio", areaType: "pot", width: 40, length: 40, sun: 7 }, -3);
  const lawn = place("lawn", { name: "Césped del fondo", areaType: "lawn", width: 600, length: 800, sun: 8 });
  const lemonCorner = place("lemon-corner", { name: "Rincón del limonero", areaType: "orchard", notes: "Al lado de la compostera.", cover: id("photo-lemonTree") });

  // Plantas y siembras.
  const plant = (name: string, data: Omit<Lot, "kind" | "x" | "y" | "width" | "length" | "soil" | "loose">, by = MARINA) =>
    add(name, { kind: "lot", x: 0, y: 0, width: 0, length: 0, soil: "", loose: true, ...data } as Lot, by, Math.max(-400, dayjs(data.date).diff(today, "day")));
  const seasonal = { lifecycle: "seasonal" } as const;
  const perennial = { lifecycle: "perennial", days: 0 } as const;

  const basil = plant("basil", { ...seasonal, parent: basilPot, species: "Albahaca", variety: "Genovesa", date: day(-40), days: 60, stage: "harvest", group: "herb", propagation: "plug", plantCount: 1, notes: "Despuntar las flores para que siga dando hojas." });
  const parsley = plant("parsley", { ...seasonal, parent: parsleyPot, species: "Perejil", variety: "Liso", date: day(-75), days: 90, stage: "harvest", group: "herb", propagation: "directSeed" });
  const rosemary = plant("rosemary", { ...perennial, parent: rosemaryPot, species: "Romero", variety: "", date: day(-420), stage: "growth", group: "herb", propagation: "cutting" });

  const packet = (name: string, data: Omit<Packet, "kind">) => add(name, { kind: "packet", ...data } as Packet, MARINA, -200);
  const radishSeeds = packet("packet-radish", { species: "Rabanito", variety: "Punta Blanca", origin: "Vivero del barrio (demo)", year, count: 300, seedSource: "purchased" });
  const tomatoSeeds = packet("packet-tomato", { species: "Tomate", variety: "Platense", origin: "Guardadas de la cosecha pasada", year: year - 1, count: 40, seedSource: "collected", testedOn: day(-140), tested: 10, sprouted: 8 });
  const cherrySeeds = packet("packet-cherry", { species: "Tomate cherry", variety: "Cherry rojo", origin: "Semillería (demo)", year, count: 50, seedSource: "purchased" });
  const pepperSeeds = packet("packet-pepper", { species: "Morrón", variety: "California Wonder", origin: "Feria de semillas (demo)", year: year - 1, count: 30, seedSource: "exchanged" });
  packet("packet-lettuce", { species: "Lechuga", variety: "Criolla", origin: "Sobre comprado (demo)", year: year - 5, count: 200, seedSource: "purchased" });
  packet("packet-basil", { species: "Albahaca", variety: "Genovesa", origin: "Vivero del barrio (demo)", year: year - 1, count: 150, seedSource: "purchased" });

  // Siembra continua de rabanitos: una tanda cada 15 días, 25 semillas del mismo sobre.
  const sowRadish = add("routine-radish", { kind: "routine", parent: radishBox, task: "sow", species: "Rabanito", packet: radishSeeds, seeds: 25, every: 15, since: day(-60), notes: "Todo el año: en verano, a media sombra." } satisfies Routine, MARINA, -60);
  const radish = (name: string, offset: number, stage: Stage, extra: Partial<Lot> = {}) =>
    plant(name, { ...seasonal, parent: radishBox, species: "Rabanito", variety: "Punta Blanca", date: day(offset), days: 30, stage, group: "root", propagation: "directSeed", packet: radishSeeds, used: 25, ...extra });
  const radish1 = radish("radish-1", -60, "finished", { finishedOn: day(-27) });
  const radish2 = radish("radish-2", -45, "finished", { finishedOn: day(-12), routineId: sowRadish });
  const radish3 = radish("radish-3", -30, "harvest", { routineId: sowRadish });
  const radish4 = radish("radish-4", -15, "growth", { routineId: sowRadish });

  // Tomates: el almácigo pasó entero al cantero; de los cherry, 3 fueron a un macetón y quedan 9.
  const tomato = plant("tomato", { ...seasonal, parent: bed, species: "Tomate", variety: "Platense", date: day(-130), transplant: day(-80), days: 120, stage: "harvest", group: "fruit", propagation: "nurserySeed", plantCount: 6, packet: tomatoSeeds, used: 12 });
  const cherryTray = plant("cherry-tray", { ...seasonal, parent: tray, species: "Tomate cherry", variety: "Cherry rojo", date: day(-45), days: 100, stage: "seedling", group: "fruit", propagation: "nurserySeed", plantCount: 9, packet: cherrySeeds, used: 15 });
  const cherryPot = plant("cherry-pot", { ...seasonal, parent: bigPot, species: "Tomate cherry", variety: "Cherry rojo", date: day(-45), transplant: day(-3), days: 100, stage: "seedling", group: "fruit", propagation: "nurserySeed", plantCount: 3, from: cherryTray });
  const pepper = plant("pepper", { ...seasonal, parent: tray, species: "Morrón", variety: "California Wonder", date: day(-75), days: 150, stage: "seedling", group: "fruit", propagation: "nurserySeed", plantCount: 8, packet: pepperSeeds, used: 10 });
  const lettuce = plant("lettuce", { ...seasonal, parent: bed, species: "Lechuga", variety: "Mantecosa", date: day(-45), days: 70, stage: "harvest", group: "leaf", propagation: "plug", plantCount: 6, notes: "Cosecha hoja por hoja, de afuera hacia adentro." });
  plant("grass", { ...perennial, parent: lawn, species: "Césped", variety: "Bermuda", date: day(-900), stage: "growth", group: "lawn", propagation: "grown" }, ADMIN);
  const lemon = plant("lemon", { ...perennial, parent: lemonCorner, species: "Limonero", variety: "Eureka", date: day(-1100), stage: "harvest", group: "fruit", propagation: "grown", notes: "Comprado en vivero, ya crecido." }, ADMIN);

  const stages: [string, Stage, number][] = [
    [radish1, "germination", -56], [radish1, "growth", -50], [radish1, "harvest", -32], [radish1, "finished", -27],
    [radish2, "germination", -41], [radish2, "growth", -35], [radish2, "harvest", -18], [radish2, "finished", -12],
    [radish3, "germination", -26], [radish3, "growth", -20], [radish3, "harvest", -3],
    [radish4, "germination", -11], [radish4, "growth", -5],
    [tomato, "germination", -123], [tomato, "seedling", -110], [tomato, "growth", -80], [tomato, "harvest", -8],
    [cherryTray, "germination", -39], [cherryTray, "seedling", -28],
    [pepper, "germination", -66], [pepper, "seedling", -50],
    [basil, "growth", -30], [basil, "harvest", -12],
    [parsley, "germination", -60], [parsley, "growth", -40], [parsley, "harvest", -15],
    [lettuce, "growth", -40], [lettuce, "harvest", -10],
  ];
  stages.forEach(([parent, stage, offset], i) => add(`stage-${i}`, { kind: "stageChange", parent, stage, date: day(offset) }, MARINA, offset));

  // Insumos: el stock vive en Inventario y ya refleja lo aplicado en la bitácora.
  const stockRows: InventoryItem[] = [];
  const stock = (name: string, item: Pick<InventoryItem, "name" | "quantity" | "unit" | "minThreshold">) => {
    const itemId = id(`stock-${name}`);
    stockRows.push({ ...item, id: itemId, containerId: GARDEN_BOX, autoSuggest: true, reusable: false, createdAt: at(-90), updatedAt: at(-1) } as InventoryItem);
    return itemId;
  };
  const supply = (name: string, data: Omit<Product, "kind">) => add(name, { kind: "product", ...data } as Product, MARINA, -90);
  const humus = supply("humus", { name: "Humus de lombriz", category: "amendment", brand: "Lombricompuesto (demo)", rate: 500, unit: "g/m²", inventoryId: stock("humus", { name: "Humus de lombriz", quantity: 3, unit: "kg", minThreshold: 1 }), instructions: "Una capa fina alrededor de la planta, sin tocar el tronco, y regar." });
  const liquid = supply("liquid", { name: "Fertilizante líquido para huerta", category: "fertilizer", brand: "Huerta Viva (demo)", rate: 5, unit: "ml/L", inventoryId: stock("liquid", { name: "Fertilizante líquido para huerta", quantity: 0.98, unit: "litros", minThreshold: 0.2 }), instructions: "Diluir en la regadera. Cada 15 días en primavera y verano." });
  const lawnFeed = supply("lawn-feed", { name: "Fertilizante para césped 15-15-15", category: "fertilizer", brand: "Pasto Verde (demo)", crop: "Césped", rate: 30, unit: "g/m²", inventoryId: stock("lawn-feed", { name: "Fertilizante para césped", quantity: 3.56, unit: "kg", minThreshold: 2 }), instructions: "Repartir parejo con el césped seco y regar enseguida." });
  const soap = supply("soap", { name: "Jabón potásico", category: "insecticide", brand: "(demo)", rate: 20, unit: "ml/L", waitDays: 1, inventoryId: stock("soap", { name: "Jabón potásico", quantity: 480, unit: "ml", minThreshold: 100 }), instructions: "Pulverizar al atardecer, también debajo de las hojas, contra pulgón y mosca blanca." });
  const neem = supply("neem", { name: "Aceite de neem", category: "insecticide", brand: "(demo)", rate: 5, unit: "ml/L", waitDays: 3, inventoryId: stock("neem", { name: "Aceite de neem", quantity: 80, unit: "ml", minThreshold: 100 }), instructions: "Emulsionar con unas gotas de jabón antes de diluir." });
  supply("substrate", { name: "Sustrato universal 20 L", category: "substrate", inventoryId: SUBSTRATE });
  supply("perlite", { name: "Perlita", category: "substrate", inventoryId: PERLITE, instructions: "Una parte cada cuatro de sustrato, para que drene la maceta." });
  supply("copper", { name: "Caldo bordelés", category: "fungicide", rate: 10, unit: "g/L", waitDays: 7, instructions: "Preventivo para tomates después de lluvias seguidas." });

  // Rutinas: lo que toca hoy, lo atrasado y lo de los próximos días.
  const routine = (name: string, data: Omit<Routine, "kind">, offset = -90) => add(name, { kind: "routine", ...data } as Routine, MARINA, offset);
  routine("routine-balcony", { parent: balcony, task: "water", every: 2 });
  const feedBasil = routine("routine-basil", { parent: basilPot, task: "fertilize", every: 15, months: WARM, productId: liquid, amount: 10, amountUnit: "ml" });
  routine("routine-tray", { parent: tray, task: "water", every: 1 });
  const waterBed = routine("routine-bed", { parent: bed, task: "water", every: 3 });
  const treatBed = routine("routine-bed-soap", { parent: bed, task: "treat", every: 14, months: WARM, productId: soap, amount: 20, amountUnit: "ml" });
  const mow = routine("routine-mow", { parent: lawn, task: "mow", every: 7, months: [9, 10, 11, 12, 1, 2, 3, 4] });
  const feedLawn = routine("routine-lawn-feed", { parent: lawn, task: "fertilize", every: 45, months: WARM, productId: lawnFeed, amount: 1440, amountUnit: "gr" });
  const feedLemon = routine("routine-lemon", { parent: lemonCorner, task: "fertilize", every: 60, productId: humus, amount: 2, amountUnit: "kg" });
  routine("routine-prune", { parent: lemonCorner, task: "prune", every: 365, months: [7, 8], since: day(-170), notes: "Poda liviana al final del invierno." });

  // Bitácora: riegos, cortes, aplicaciones con stock, cosechas, catas, trasplantes y fotos.
  const lots = rows.filter((r): r is GardenRow<Lot> => r.kind === "lot");
  const reached = (placeId: string, date: string) =>
    lots.filter((l) => l.parent === placeId && l.date <= date && (!l.finishedOn || l.finishedOn >= date)).map((l) => l.id);
  let n = 0;
  const care = (data: Omit<Care, "kind" | "date" | "note"> & { note?: string }, offset: number, by = MARINA) => {
    const date = day(offset);
    const onPlace = rows.find((r) => r.id === data.parent)?.kind === "bed";
    const kid = by === LUCA;
    return add(`care-${n++}`, {
      kind: "care",
      note: "",
      date,
      ...data,
      ...(onPlace && !kid ? { affectedLots: reached(data.parent, date) } : {}),
    } as Care, by, offset);
  };

  care({ parent: balcony, action: "water", volumeLiters: 3 }, -4);
  care({ parent: balcony, action: "water", volumeLiters: 3, note: "Lo regué yo." }, -2, LUCA);
  care({ parent: tray, action: "water", note: "Con el rociador." }, -1, LUCA);
  care({ parent: bed, action: "water", volumeLiters: 20, routineId: waterBed }, -1);
  for (const offset of [-21, -14, -7]) care({ parent: lawn, action: "mow", cutHeightCm: 5, routineId: mow }, offset, ADMIN);

  const applied = (product: string, name: string, extra: Partial<Care>) => ({ action: "apply" as const, productId: product, product: name, ...extra });
  for (const offset of [-31, -16])
    care({ parent: basilPot, ...applied(liquid, "Fertilizante líquido para huerta", { waitDays: 0, spent: 10, spentUnit: "ml", dose: "10 ml", stockItem: id("stock-liquid"), stockTaken: 0.01, routineId: feedBasil }) }, offset);
  care({ parent: lawn, ...applied(lawnFeed, "Fertilizante para césped 15-15-15", { waitDays: 0, rate: 30, unit: "g/m²", basis: 48, dose: "1440 g", spent: 1440, spentUnit: "gr", stockItem: id("stock-lawn-feed"), stockTaken: 1.44, routineId: feedLawn }) }, -40, ADMIN);
  care({ parent: lemonCorner, ...applied(humus, "Humus de lombriz", { waitDays: 0, spent: 2, spentUnit: "kg", dose: "2 kg", stockItem: id("stock-humus"), stockTaken: 2, routineId: feedLemon }) }, -20, ADMIN);
  care({ parent: bed, ...applied(soap, "Jabón potásico", { waitDays: 1, rate: 20, unit: "ml/L", basis: 1, dose: "20 ml", spent: 20, spentUnit: "ml", stockItem: id("stock-soap"), stockTaken: 20, routineId: treatBed, note: "Pulgón en las lechugas de la punta." }) }, -10);
  care({ parent: lettuce, ...applied(neem, "Aceite de neem", { waitDays: 3, rate: 5, unit: "ml/L", basis: 2, dose: "10 ml", spent: 10, spentUnit: "ml", stockItem: id("stock-neem"), stockTaken: 10, note: "Volvió el pulgón: esperar 3 días para cosechar." }) }, -1);

  care({ parent: tomato, action: "move", fromPlace: tray, toPlace: bed }, -80);
  care({ parent: cherryPot, action: "move", fromPlace: tray, toPlace: bigPot }, -3);
  care({ parent: tomato, action: "prune", note: "Saqué los chupones y até al tutor." }, -20);
  care({ parent: lemon, action: "pest", note: "Algunas cochinillas en las ramas de adentro. Las saqué con un algodón con alcohol." }, -35, ADMIN);
  care({ parent: radish3, action: "thin", note: "Raleé a 5 cm entre plantas." }, -20);

  const harvest = (parent: string, offset: number, grams: number, units?: number, by = MARINA) =>
    care({ parent, action: "pick", grams, ...(units ? { units } : {}) }, offset, by);
  harvest(radish1, -28, 410, 22);
  const radishPick = harvest(radish2, -14, 380, 20);
  harvest(radish3, -1, 150, 8);
  const tomatoPick = harvest(tomato, -6, 650, 5);
  harvest(tomato, -1, 900, 7);
  harvest(lettuce, -6, 300);
  harvest(lettuce, -2, 250);
  harvest(basil, -4, 40);
  harvest(parsley, -9, 60);
  const lemonPick = harvest(lemon, -10, 1800, 12, ADMIN);

  const taste = (parent: string, harvestId: string, offset: number, by: string, flavor: string, texture: string, aroma: string, note = "") =>
    care({ parent, action: "taste", harvestId, flavor, texture, aroma, note }, offset, by);
  taste(radish2, radishPick, -13, ELENA, "Picante suave", "Crocante", "Fresco", "Los más chicos, más ricos.");
  taste(radish2, radishPick, -13, TOMAS, "Pica bastante", "Firme", "Terroso", "Para la ensalada, cortados finitos.");
  taste(tomato, tomatoPick, -5, MARINA, "Dulce y ácido", "Carnoso", "A planta de tomate", "Ideal para el tuco.");
  taste(lemon, lemonPick, -9, ELENA, "Ácido y jugoso", "Cáscara fina", "Muy perfumado");

  const photo = (name: PhotoName, parent: string, offset: number, note: string, by = MARINA) => {
    const careId = care({ parent, action: "photo", photoId: id(`photo-${name}`), note }, offset, by);
    photoRows.push({ id: id(`photo-${name}`), ownerType: "garden", ownerId: careId, ...photos[name], mime: "image/webp", createdBy: by, createdAt: at(offset) });
  };
  photo("planter", balcony, -3, "El macetero con la albahaca, el perejil y el romero.");
  photo("radishBox", radishBox, -1, "Cuatro tandas a la vista: recién sembrado, brotes, creciendo y para cosechar.", ADMIN);
  photo("radishHarvest", radish2, -14, "Cosecha de la segunda tanda.");
  photo("seedTray", tray, -3, "Pasamos 3 plantines de cherry al macetón. Quedan 9 y los morrones.", LUCA);
  photo("tomatoBed", bed, -2, "Los primeros tomates rojos. Las lechugas adelante.");
  photo("lawn", lawn, -7, "Recién cortado, a 5 cm.", ADMIN);
  photo("lemonTree", lemon, -10, "Cosecha grande: 12 limones.", ADMIN);
  photo("compost", lemonCorner, -20, "La compostera de al lado: la de la derecha ya está lista.", ADMIN);
  photo("basil", basil, -2, "Empezó a florecer: hay que despuntarla para que siga dando hojas.");
  photo("parsley", parsley, -6, "Tupido. Se corta de afuera hacia adentro.");
  photo("rosemary", rosemary, -12, "Florecido. Las abejas lo visitan todos los días.", ADMIN);
  photo("cherryPot", cherryPot, -3, "Recién trasplantados, cada uno con su tutor.", ADMIN);
  photo("lettuce", lettuce, -4, "Las mantecosas después del riego. Ya se puede cortar hoja por hoja.");
  photo("pepper", pepper, -1, "Los morrones ya tienen seis hojas: pronto al cantero.", LUCA);

  const preparation = (name: string, data: Omit<Preparation, "kind">, offset: number) =>
    add(name, { kind: "preparation", ...data } as Preparation, MARINA, offset);
  preparation("compost", { name: "Compostera de dos cajones", place: "Fondo, junto al limonero", date: day(-60), ingredients: "Restos de verdura y fruta, yerba, borra de café, hojas secas y cáscaras de huevo", instructions: "Una parte de verdes por dos de secos. Dar vuelta cada 15 días y mantener húmedo como una esponja escurrida.", inspectOn: day(2), status: "curing" }, -60);
  preparation("nettle", { name: "Purín de ortiga", place: "Galpón", date: day(-8), ingredients: "1 kg de ortiga fresca en 10 L de agua de lluvia", instructions: "Revolver todos los días. Está listo cuando deja de hacer espuma. Usar diluido 1 en 10.", inspectOn: day(-1), status: "started" }, -8);

  return { garden: rows, inventory: stockRows, photos: photoRows };
}
