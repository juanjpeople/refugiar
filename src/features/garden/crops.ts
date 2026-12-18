/**
 * Guía de cultivos incluida en la app (funciona sin conexión).
 *
 * Los meses de AMBA / Pampa húmeda siguen el planificador de ProHuerta. Patagonia y NEA se
 * adaptan por tipo de cultivo (de estación cálida o fresca) a sus heladas y veranos. Cuyo y NOA
 * usan el calendario templado. La UI aclara en cada caso de dónde sale el dato.
 * Los textos viven acá con `{ es, en }`, como las plantillas de `house-setup/templates.ts`.
 */
import type { Locale } from "@/i18n/config";
import { regions, type CropGroup, type Propagation } from "./domain";

type Text = Record<Locale, string>;
export type Months = number[];
export interface Windows {
  direct?: Months;
  nursery?: Months;
  transplant?: Months;
}
export const windowKinds = ["direct", "nursery", "transplant"] as const;
export type WindowKind = (typeof windowKinds)[number];

export const families = [
  "solanaceae",
  "cucurbitaceae",
  "brassicaceae",
  "fabaceae",
  "alliums",
  "apiaceae",
  "amaranthaceae",
  "asteraceae",
  "lamiaceae",
  "poaceae",
  "rosaceae",
  "other",
] as const;
export type Family = (typeof families)[number];

/** Fichas de cocina de la Biblioteca de huerta (`garden.<clave>Title` / `Body`). */
export const kitchenGuides = [
  "tomatoGuide",
  "pepperGuide",
  "chardGuide",
  "squashGuide",
  "parsleyGuide",
  "basilGuide",
  "oreganoGuide",
  "rosemaryGuide",
] as const;
export type KitchenGuide = (typeof kitchenGuides)[number];

export interface Crop {
  id: string;
  /** Ficha de la Biblioteca que cuenta su uso en la cocina. */
  kitchen?: KitchenGuide;
  name: Text;
  aliases: string[];
  group: CropGroup;
  family: Family;
  /** Cálido: no tolera heladas. Fresco: prefiere otoño, invierno o primavera. */
  season: "warm" | "cool";
  propagation: Propagation;
  /** Días orientativos desde la siembra hasta la primera cosecha. */
  days: number;
  /** Planta permanente (aromáticas de mata, frutilla): no termina con la cosecha. */
  perennial?: boolean;
  /** Días entre tandas para la siembra escalonada, cuando la guía lo recomienda. */
  succession?: number;
  /** Días en el almácigo antes del trasplante, si se hace almácigo. */
  nurseryDays?: number;
  /** Distancia entre plantas y entre hileras, en cm. */
  spacing: { plant: number; row: number };
  /** Profundidad de siembra en cm. */
  depth: number;
  sun: "full" | "partial";
  /** Años orientativos de vida de la semilla bien guardada. */
  seedYears?: number;
  windows: Windows;
  /** Ventanas propias por región, cuando la adaptación automática no alcanza. */
  regional?: Partial<Record<string, Windows>>;
  companions: string[];
  avoid: string[];
  tips: Text[];
}

export const crops: Crop[] = [
  {
    id: "tomato",
    kitchen: "tomatoGuide",
    name: { es: "Tomate", en: "Tomato" },
    aliases: ["tomato", "tomate cherry", "cherry"],
    group: "fruit",
    family: "solanaceae",
    season: "warm",
    propagation: "nurserySeed",
    days: 120,
    nurseryDays: 45,
    spacing: { plant: 50, row: 80 },
    depth: 0.5,
    sun: "full",
    seedYears: 4,
    windows: { nursery: [7, 8, 9], transplant: [10, 11] },
    companions: ["basil", "parsley", "onion", "carrot", "lettuce", "marigold"],
    avoid: ["potato", "fennel"],
    tips: [
      {
        es: "Trasplantá cuando pase la última helada.",
        en: "Transplant after the last frost.",
      },
      {
        es: "Poné el tutor al trasplantar para no lastimar raíces después.",
        en: "Set the stake at transplant so you don't hurt the roots later.",
      },
      {
        es: "Regá al pie y sin mojar las hojas. Así bajás el riesgo de hongos.",
        en: "Water at the base and keep leaves dry. It lowers the risk of fungus.",
      },
      {
        es: "Sacá los brotes de las axilas si lo conducís a un solo tallo.",
        en: "Pinch side shoots if you train it to a single stem.",
      },
    ],
  },
  {
    id: "pepper",
    kitchen: "pepperGuide",
    name: { es: "Pimiento", en: "Pepper" },
    aliases: ["pepper", "morrón", "morron", "ají", "aji", "chile"],
    group: "fruit",
    family: "solanaceae",
    season: "warm",
    propagation: "nurserySeed",
    days: 150,
    nurseryDays: 60,
    spacing: { plant: 40, row: 60 },
    depth: 0.5,
    sun: "full",
    seedYears: 2,
    windows: { nursery: [7, 8], transplant: [10, 11] },
    companions: ["basil", "onion", "carrot"],
    avoid: ["fennel", "bean"],
    tips: [
      {
        es: "El almácigo necesita calor. Tenelo bajo cubierta o adentro.",
        en: "The seedbed needs warmth. Keep it under cover or indoors.",
      },
      {
        es: "Germina lento: puede tardar dos o tres semanas.",
        en: "It sprouts slowly: it can take two or three weeks.",
      },
      {
        es: "Atá la planta si se carga de frutos.",
        en: "Tie the plant if it gets heavy with fruit.",
      },
    ],
  },
  {
    id: "eggplant",
    name: { es: "Berenjena", en: "Eggplant" },
    aliases: ["eggplant", "aubergine"],
    group: "fruit",
    family: "solanaceae",
    season: "warm",
    propagation: "nurserySeed",
    days: 150,
    nurseryDays: 60,
    spacing: { plant: 50, row: 80 },
    depth: 0.5,
    sun: "full",
    seedYears: 4,
    windows: { nursery: [7, 8, 9], transplant: [10, 11] },
    companions: ["bean", "basil", "marigold"],
    avoid: ["potato", "fennel"],
    tips: [
      {
        es: "Es la más friolenta de su familia. Esperá suelo tibio para trasplantar.",
        en: "It's the most cold-sensitive of its family. Wait for warm soil to transplant.",
      },
      {
        es: "Cosechala con la piel brillante. Opaca ya está pasada.",
        en: "Pick it while the skin is glossy. Dull skin means it's past its best.",
      },
    ],
  },
  {
    id: "potato",
    name: { es: "Papa", en: "Potato" },
    aliases: ["potato", "patata"],
    group: "root",
    family: "solanaceae",
    season: "cool",
    propagation: "bulb",
    days: 120,
    spacing: { plant: 30, row: 70 },
    depth: 10,
    sun: "full",
    windows: { direct: [8, 9, 2] },
    companions: ["bean", "pea", "broadBean", "marigold"],
    avoid: ["tomato", "eggplant", "squash", "cucumber"],
    tips: [
      {
        es: "Plantá papas semilla sanas, con brotes cortos y firmes.",
        en: "Plant healthy seed potatoes with short, firm sprouts.",
      },
      {
        es: "Aporcá cuando las plantas tengan unos 20 cm. Así los tubérculos no se ponen verdes.",
        en: "Hill up soil when plants reach about 20 cm. It keeps tubers from turning green.",
      },
      {
        es: "No repitas papa ni tomate en el mismo lugar al año siguiente.",
        en: "Don't repeat potato or tomato in the same spot the next year.",
      },
    ],
  },
  {
    id: "squash",
    kitchen: "squashGuide",
    name: { es: "Zapallo", en: "Squash" },
    aliases: [
      "squash",
      "pumpkin",
      "calabaza",
      "anco",
      "zapallo anco",
      "zapallo plomo",
    ],
    group: "fruit",
    family: "cucurbitaceae",
    season: "warm",
    propagation: "directSeed",
    days: 120,
    spacing: { plant: 100, row: 150 },
    depth: 3,
    sun: "full",
    seedYears: 5,
    windows: { direct: [10, 11, 12] },
    companions: ["corn", "bean", "marigold"],
    avoid: ["potato"],
    tips: [
      {
        es: "Necesita mucho lugar. Las guías ocupan más de un metro.",
        en: "It needs a lot of room. Vines spread over a metre.",
      },
      {
        es: "Cosechalo con el cabo seco y la cáscara dura. Así se guarda meses.",
        en: "Harvest when the stem is dry and the skin is hard. Then it keeps for months.",
      },
    ],
  },
  {
    id: "zucchini",
    name: { es: "Zapallito", en: "Zucchini" },
    aliases: ["zucchini", "courgette", "zapallito de tronco", "zucchini verde"],
    group: "fruit",
    family: "cucurbitaceae",
    season: "warm",
    propagation: "directSeed",
    days: 60,
    spacing: { plant: 80, row: 100 },
    depth: 3,
    sun: "full",
    seedYears: 5,
    windows: { direct: [9, 10, 11, 12, 1] },
    companions: ["corn", "bean", "marigold"],
    avoid: ["potato"],
    tips: [
      {
        es: "Cosechá seguido y chicos. La planta produce más.",
        en: "Pick often and small. The plant produces more.",
      },
      {
        es: "El oídio aparece como polvo blanco en las hojas. Regá al pie y dejá aire entre plantas.",
        en: "Powdery mildew shows as white dust on leaves. Water at the base and leave air between plants.",
      },
    ],
  },
  {
    id: "cucumber",
    name: { es: "Pepino", en: "Cucumber" },
    aliases: ["cucumber"],
    group: "fruit",
    family: "cucurbitaceae",
    season: "warm",
    propagation: "directSeed",
    days: 70,
    spacing: { plant: 40, row: 100 },
    depth: 2,
    sun: "full",
    seedYears: 5,
    windows: { direct: [10, 11, 12] },
    companions: ["bean", "corn", "lettuce"],
    avoid: ["potato"],
    tips: [
      {
        es: "Con espaldera ocupa menos y los frutos salen derechos.",
        en: "On a trellis it takes less room and fruits grow straight.",
      },
      {
        es: "Riego parejo: la falta de agua lo vuelve amargo.",
        en: "Water evenly: drought makes it bitter.",
      },
    ],
  },
  {
    id: "melon",
    name: { es: "Melón", en: "Melon" },
    aliases: ["melon", "melón"],
    group: "fruit",
    family: "cucurbitaceae",
    season: "warm",
    propagation: "directSeed",
    days: 100,
    spacing: { plant: 80, row: 150 },
    depth: 2,
    sun: "full",
    seedYears: 5,
    windows: { direct: [10, 11] },
    companions: ["corn", "marigold"],
    avoid: ["potato"],
    tips: [
      {
        es: "Pide pleno sol y suelo que drene bien.",
        en: "It needs full sun and well-drained soil.",
      },
      {
        es: "Está listo cuando huele dulce y el cabito se suelta solo.",
        en: "It's ready when it smells sweet and the stem slips off easily.",
      },
    ],
  },
  {
    id: "watermelon",
    name: { es: "Sandía", en: "Watermelon" },
    aliases: ["watermelon", "sandia"],
    group: "fruit",
    family: "cucurbitaceae",
    season: "warm",
    propagation: "directSeed",
    days: 100,
    spacing: { plant: 100, row: 200 },
    depth: 2,
    sun: "full",
    seedYears: 5,
    windows: { direct: [10, 11] },
    companions: ["corn", "marigold"],
    avoid: ["potato"],
    tips: [
      {
        es: "Necesita mucho calor y lugar.",
        en: "It needs plenty of heat and room.",
      },
      {
        es: "Lista cuando se seca el zarcillo más cercano y la mancha de apoyo se pone amarilla.",
        en: "Ready when the nearest tendril dries and the ground spot turns yellow.",
      },
    ],
  },
  {
    id: "corn",
    name: { es: "Maíz (choclo)", en: "Sweet corn" },
    aliases: ["maíz", "maiz", "choclo", "corn", "sweet corn"],
    group: "fruit",
    family: "poaceae",
    season: "warm",
    propagation: "directSeed",
    days: 100,
    spacing: { plant: 25, row: 70 },
    depth: 4,
    sun: "full",
    seedYears: 2,
    windows: { direct: [10, 11, 12] },
    companions: ["bean", "squash", "zucchini", "cucumber"],
    avoid: [],
    tips: [
      {
        es: "Sembrá en bloque de varias hileras cortas. Así se poliniza mejor.",
        en: "Sow in a block of several short rows. It pollinates better.",
      },
      {
        es: "El choclo está listo cuando las barbas se secan y el grano da jugo lechoso.",
        en: "Corn is ready when silks dry and kernels give milky juice.",
      },
    ],
  },
  {
    id: "bean",
    succession: 21,
    name: { es: "Poroto (chaucha)", en: "Bean" },
    aliases: ["poroto", "chaucha", "bean", "green bean", "judía"],
    group: "legume",
    family: "fabaceae",
    season: "warm",
    propagation: "directSeed",
    days: 65,
    spacing: { plant: 10, row: 50 },
    depth: 3,
    sun: "full",
    seedYears: 3,
    windows: { direct: [10, 11, 12, 1] },
    companions: ["corn", "squash", "potato", "carrot", "cucumber"],
    avoid: ["onion", "garlic", "leek"],
    tips: [
      {
        es: "Las variedades de enrame necesitan un tutor de dos metros.",
        en: "Climbing varieties need a two-metre support.",
      },
      {
        es: "Escaloná siembras cada tres semanas para cosechar todo el verano.",
        en: "Stagger sowings every three weeks to harvest all summer.",
      },
      {
        es: "Deja nitrógeno en el suelo. Después conviene una hoja o un fruto.",
        en: "It leaves nitrogen in the soil. A leaf or fruit crop fits well after it.",
      },
    ],
  },
  {
    id: "pea",
    name: { es: "Arveja", en: "Pea" },
    aliases: ["arveja", "pea", "guisante", "chícharo"],
    group: "legume",
    family: "fabaceae",
    season: "cool",
    propagation: "directSeed",
    days: 120,
    spacing: { plant: 5, row: 50 },
    depth: 3,
    sun: "full",
    seedYears: 3,
    windows: { direct: [4, 5, 6, 7] },
    regional: { Patagonia: { direct: [8, 9, 10] } },
    companions: ["carrot", "radish", "lettuce", "potato", "spinach"],
    avoid: ["onion", "garlic", "leek"],
    tips: [
      {
        es: "Poné una red o ramas para que trepe.",
        en: "Give it a net or twigs to climb.",
      },
      {
        es: "Cosechá las vainas llenas pero tiernas.",
        en: "Pick pods when full but still tender.",
      },
    ],
  },
  {
    id: "broadBean",
    name: { es: "Haba", en: "Broad bean" },
    aliases: ["haba", "broad bean", "fava"],
    group: "legume",
    family: "fabaceae",
    season: "cool",
    propagation: "directSeed",
    days: 150,
    spacing: { plant: 20, row: 60 },
    depth: 4,
    sun: "full",
    seedYears: 4,
    windows: { direct: [3, 4, 5, 6] },
    regional: { Patagonia: { direct: [8, 9, 10] } },
    companions: ["potato", "lettuce", "spinach"],
    avoid: ["onion", "garlic", "leek"],
    tips: [
      {
        es: "Despuntá la planta cuando aparecen los primeros frutos. Frena al pulgón negro.",
        en: "Pinch the tips once the first pods appear. It slows black aphids.",
      },
      { es: "Aguanta el frío del invierno.", en: "It handles winter cold." },
    ],
  },
  {
    id: "lettuce",
    name: { es: "Lechuga", en: "Lettuce" },
    aliases: [
      "lettuce",
      "lechuga mantecosa",
      "lechuga crespa",
      "lechuga morada",
    ],
    group: "leaf",
    family: "asteraceae",
    season: "cool",
    propagation: "nurserySeed",
    days: 70,
    nurseryDays: 30,
    spacing: { plant: 25, row: 30 },
    depth: 0.5,
    sun: "partial",
    seedYears: 3,
    windows: {
      direct: [2, 3, 4, 8, 9, 10],
      nursery: [2, 3, 4, 5, 8, 9, 10, 11],
      transplant: [3, 4, 5, 6, 9, 10, 11, 12],
    },
    companions: ["radish", "carrot", "cucumber", "onion", "tomato"],
    avoid: [],
    tips: [
      {
        es: "Sembrá poco cada quince días. Así tenés lechuga siempre y no toda junta.",
        en: "Sow a little every two weeks. You get lettuce all along, not all at once.",
      },
      {
        es: "En verano elegí variedades para calor y dale media sombra.",
        en: "In summer pick heat-tolerant varieties and give it some shade.",
      },
      {
        es: "Con calor se espiga y amarga. Cosechala antes.",
        en: "Heat makes it bolt and turn bitter. Pick it before that.",
      },
    ],
  },
  {
    id: "chard",
    kitchen: "chardGuide",
    name: { es: "Acelga", en: "Chard" },
    aliases: ["chard", "swiss chard"],
    group: "leaf",
    family: "amaranthaceae",
    season: "cool",
    propagation: "directSeed",
    days: 70,
    nurseryDays: 30,
    spacing: { plant: 30, row: 40 },
    depth: 2,
    sun: "partial",
    seedYears: 4,
    windows: {
      direct: [2, 3, 4, 8, 9, 10],
      nursery: [2, 3, 8, 9],
      transplant: [3, 4, 9, 10],
    },
    companions: ["lettuce", "onion", "bean"],
    avoid: [],
    tips: [
      {
        es: "Cortá las hojas de afuera y dejá el centro. Sigue dando por meses.",
        en: "Cut outer leaves and leave the centre. It keeps producing for months.",
      },
      {
        es: "Cada semilla es un glomérulo con varias plantas. Raleá a una.",
        en: "Each seed is a cluster with several plants. Thin to one.",
      },
    ],
  },
  {
    id: "spinach",
    name: { es: "Espinaca", en: "Spinach" },
    aliases: ["spinach"],
    group: "leaf",
    family: "amaranthaceae",
    season: "cool",
    propagation: "directSeed",
    days: 60,
    spacing: { plant: 10, row: 30 },
    depth: 2,
    sun: "partial",
    seedYears: 3,
    windows: { direct: [3, 4, 5, 8, 9] },
    companions: ["pea", "broadBean", "radish", "lettuce"],
    avoid: [],
    tips: [
      {
        es: "Es de clima fresco. Con días largos y calor se espiga.",
        en: "It's a cool-season crop. Long hot days make it bolt.",
      },
      {
        es: "Dejá la semilla en remojo una noche antes de sembrar.",
        en: "Soak seeds overnight before sowing.",
      },
    ],
  },
  {
    id: "beet",
    name: { es: "Remolacha", en: "Beetroot" },
    aliases: ["beet", "beetroot", "betabel"],
    group: "root",
    family: "amaranthaceae",
    season: "cool",
    propagation: "directSeed",
    days: 90,
    nurseryDays: 30,
    spacing: { plant: 10, row: 30 },
    depth: 2,
    sun: "full",
    seedYears: 4,
    windows: {
      direct: [2, 3, 4, 8, 9, 10],
      nursery: [2, 3, 8, 9],
      transplant: [3, 4, 9, 10],
    },
    companions: ["lettuce", "onion", "garlic"],
    avoid: ["bean"],
    tips: [
      {
        es: "Raleá a 10 cm. Las hojas del raleo se comen.",
        en: "Thin to 10 cm. The thinned leaves are edible.",
      },
      {
        es: "Cosechala del tamaño de una pelota de tenis. Más grande se pone fibrosa.",
        en: "Harvest at tennis-ball size. Bigger ones get woody.",
      },
    ],
  },
  {
    id: "carrot",
    name: { es: "Zanahoria", en: "Carrot" },
    aliases: ["carrot"],
    group: "root",
    family: "apiaceae",
    season: "cool",
    propagation: "directSeed",
    days: 120,
    spacing: { plant: 5, row: 25 },
    depth: 1,
    sun: "full",
    seedYears: 3,
    windows: { direct: [2, 3, 4, 8, 9, 10] },
    companions: ["onion", "leek", "lettuce", "radish", "tomato", "pea"],
    avoid: ["dill"],
    tips: [
      {
        es: "Suelo suelto y sin piedras. Si no, la raíz sale torcida.",
        en: "Loose soil without stones. Otherwise the root grows crooked.",
      },
      {
        es: "Mantené húmeda la superficie hasta que nazca. Tarda dos o tres semanas.",
        en: "Keep the surface moist until it sprouts. It takes two or three weeks.",
      },
      {
        es: "Mezclá la semilla con arena o con rabanito para marcar la hilera.",
        en: "Mix the seed with sand or radish to mark the row.",
      },
    ],
  },
  {
    id: "radish",
    succession: 15,
    name: { es: "Rabanito", en: "Radish" },
    aliases: ["radish", "rábano", "rabano"],
    group: "root",
    family: "brassicaceae",
    season: "cool",
    propagation: "directSeed",
    days: 30,
    spacing: { plant: 3, row: 15 },
    depth: 1,
    sun: "full",
    seedYears: 4,
    windows: { direct: [2, 3, 4, 5, 6, 7, 8, 9, 10, 11] },
    companions: ["lettuce", "carrot", "pea", "spinach"],
    avoid: [],
    tips: [
      {
        es: "Es el más rápido: en un mes cosechás.",
        en: "It's the fastest: you harvest in a month.",
      },
      {
        es: "Escaloná siembras cada quince días.",
        en: "Stagger sowings every two weeks.",
      },
      {
        es: "Si se pasa de tiempo se ahueca y pica.",
        en: "If left too long it gets hollow and hot.",
      },
    ],
  },
  {
    id: "arugula",
    name: { es: "Rúcula", en: "Arugula" },
    aliases: ["rucula", "arugula", "rocket"],
    group: "leaf",
    family: "brassicaceae",
    season: "cool",
    propagation: "directSeed",
    days: 40,
    spacing: { plant: 5, row: 20 },
    depth: 0.5,
    sun: "partial",
    seedYears: 4,
    windows: { direct: [2, 3, 4, 5, 8, 9, 10, 11] },
    companions: ["lettuce", "carrot", "beet"],
    avoid: [],
    tips: [
      {
        es: "Con calor se espiga y pica más.",
        en: "Heat makes it bolt and taste hotter.",
      },
      {
        es: "Cortá hojas jóvenes y vuelve a brotar.",
        en: "Cut young leaves and it regrows.",
      },
    ],
  },
  {
    id: "cabbage",
    name: { es: "Repollo", en: "Cabbage" },
    aliases: ["cabbage", "col"],
    group: "leaf",
    family: "brassicaceae",
    season: "cool",
    propagation: "nurserySeed",
    days: 130,
    nurseryDays: 40,
    spacing: { plant: 50, row: 60 },
    depth: 1,
    sun: "full",
    seedYears: 4,
    windows: { nursery: [2, 3, 8, 9], transplant: [4, 5, 10, 11] },
    companions: ["onion", "lettuce", "beet", "marigold"],
    avoid: ["tomato", "strawberry"],
    tips: [
      {
        es: "Revisá el envés de las hojas: ahí ponen huevos las mariposas blancas.",
        en: "Check the underside of leaves: white butterflies lay eggs there.",
      },
      {
        es: "Pide suelo rico en materia orgánica.",
        en: "It needs soil rich in organic matter.",
      },
    ],
  },
  {
    id: "broccoli",
    name: { es: "Brócoli", en: "Broccoli" },
    aliases: ["broccoli", "brocoli", "brócoli"],
    group: "leaf",
    family: "brassicaceae",
    season: "cool",
    propagation: "nurserySeed",
    days: 120,
    nurseryDays: 35,
    spacing: { plant: 50, row: 60 },
    depth: 1,
    sun: "full",
    seedYears: 4,
    windows: { nursery: [1, 2, 3], transplant: [3, 4] },
    companions: ["onion", "lettuce", "beet"],
    avoid: ["tomato", "strawberry"],
    tips: [
      {
        es: "Cortá la cabeza con los botones cerrados. Después salen brotes laterales.",
        en: "Cut the head while buds are closed. Side shoots come after.",
      },
    ],
  },
  {
    id: "cauliflower",
    name: { es: "Coliflor", en: "Cauliflower" },
    aliases: ["cauliflower"],
    group: "leaf",
    family: "brassicaceae",
    season: "cool",
    propagation: "nurserySeed",
    days: 150,
    nurseryDays: 35,
    spacing: { plant: 60, row: 70 },
    depth: 1,
    sun: "full",
    seedYears: 4,
    windows: { nursery: [1, 2], transplant: [3, 4] },
    companions: ["onion", "lettuce", "beet"],
    avoid: ["tomato", "strawberry"],
    tips: [
      {
        es: "Cuando asoma la cabeza, cubrila con sus hojas para que quede blanca.",
        en: "When the head shows, fold leaves over it to keep it white.",
      },
    ],
  },
  {
    id: "onion",
    name: { es: "Cebolla", en: "Onion" },
    aliases: ["onion"],
    group: "root",
    family: "alliums",
    season: "cool",
    propagation: "nurserySeed",
    days: 210,
    nurseryDays: 60,
    spacing: { plant: 10, row: 30 },
    depth: 1,
    sun: "full",
    seedYears: 1,
    windows: { nursery: [3, 4, 5], transplant: [6, 7, 8] },
    regional: { Patagonia: { nursery: [8, 9], transplant: [10, 11] } },
    companions: ["carrot", "lettuce", "beet", "tomato", "chard"],
    avoid: ["bean", "pea", "broadBean"],
    tips: [
      {
        es: "La variedad define la fecha. Revisá el sobre: hay de día corto y de día largo.",
        en: "The variety sets the date. Check the packet: there are short-day and long-day types.",
      },
      {
        es: "La semilla dura poco. Usá la de este año.",
        en: "The seed doesn't last. Use this year's.",
      },
      {
        es: "Cosechá cuando las hojas se vuelcan y se secan.",
        en: "Harvest when leaves flop over and dry.",
      },
    ],
  },
  {
    id: "scallion",
    name: { es: "Cebolla de verdeo", en: "Spring onion" },
    aliases: ["verdeo", "spring onion", "scallion", "green onion"],
    group: "leaf",
    family: "alliums",
    season: "cool",
    propagation: "directSeed",
    days: 90,
    spacing: { plant: 5, row: 25 },
    depth: 1,
    sun: "full",
    seedYears: 1,
    windows: { direct: [2, 3, 4, 8, 9, 10] },
    companions: ["carrot", "lettuce", "beet"],
    avoid: ["bean", "pea"],
    tips: [
      {
        es: "Si cortás a 3 cm del suelo, rebrota.",
        en: "Cut 3 cm above the soil and it regrows.",
      },
    ],
  },
  {
    id: "leek",
    name: { es: "Puerro", en: "Leek" },
    aliases: ["leek"],
    group: "leaf",
    family: "alliums",
    season: "cool",
    propagation: "nurserySeed",
    days: 150,
    nurseryDays: 60,
    spacing: { plant: 10, row: 30 },
    depth: 1,
    sun: "full",
    seedYears: 2,
    windows: { nursery: [2, 3, 4, 8, 9], transplant: [5, 6, 10, 11] },
    companions: ["carrot", "lettuce", "onion"],
    avoid: ["bean", "pea"],
    tips: [
      {
        es: "Trasplantá en un surco hondo y aporcá. Así la parte blanca crece más.",
        en: "Transplant into a deep furrow and hill up. The white part grows longer.",
      },
    ],
  },
  {
    id: "garlic",
    name: { es: "Ajo", en: "Garlic" },
    aliases: ["garlic"],
    group: "root",
    family: "alliums",
    season: "cool",
    propagation: "bulb",
    days: 220,
    spacing: { plant: 10, row: 25 },
    depth: 3,
    sun: "full",
    windows: { direct: [3, 4, 5] },
    regional: { NEA: { direct: [3, 4] } },
    companions: ["carrot", "beet", "tomato", "strawberry", "lettuce"],
    avoid: ["bean", "pea", "broadBean"],
    tips: [
      {
        es: "Plantá los dientes más grandes, con la punta hacia arriba.",
        en: "Plant the biggest cloves, tip up.",
      },
      {
        es: "Dejá de regar cuando las hojas empiezan a amarillear.",
        en: "Stop watering when leaves start to yellow.",
      },
    ],
  },
  {
    id: "parsley",
    kitchen: "parsleyGuide",
    name: { es: "Perejil", en: "Parsley" },
    aliases: ["parsley"],
    group: "herb",
    family: "apiaceae",
    season: "cool",
    propagation: "directSeed",
    days: 90,
    spacing: { plant: 15, row: 25 },
    depth: 1,
    sun: "partial",
    seedYears: 2,
    windows: { direct: [2, 3, 4, 8, 9, 10] },
    companions: ["tomato", "carrot", "lettuce"],
    avoid: [],
    tips: [
      {
        es: "Tarda en nacer: hasta un mes. Remojá la semilla un día antes.",
        en: "It's slow to sprout: up to a month. Soak the seed a day before.",
      },
      {
        es: "Cortá las hojas de afuera por encima de la base.",
        en: "Cut outer leaves above the base.",
      },
    ],
  },
  {
    id: "cilantro",
    name: { es: "Cilantro", en: "Cilantro" },
    aliases: ["coriander", "coriandro", "cilantro"],
    group: "herb",
    family: "apiaceae",
    season: "cool",
    propagation: "directSeed",
    days: 50,
    spacing: { plant: 10, row: 25 },
    depth: 1,
    sun: "partial",
    seedYears: 2,
    windows: { direct: [2, 3, 4, 5, 8, 9, 10] },
    companions: ["tomato", "lettuce"],
    avoid: ["fennel"],
    tips: [
      {
        es: "Con calor florece enseguida. Sembralo en otoño o primavera.",
        en: "Heat makes it flower fast. Sow in autumn or spring.",
      },
    ],
  },
  {
    id: "basil",
    kitchen: "basilGuide",
    name: { es: "Albahaca", en: "Basil" },
    aliases: ["basil"],
    group: "herb",
    family: "lamiaceae",
    season: "warm",
    propagation: "nurserySeed",
    days: 60,
    nurseryDays: 30,
    spacing: { plant: 25, row: 30 },
    depth: 0.5,
    sun: "full",
    seedYears: 4,
    windows: {
      direct: [10, 11, 12],
      nursery: [8, 9, 10],
      transplant: [10, 11, 12],
    },
    companions: ["tomato", "pepper", "eggplant"],
    avoid: [],
    tips: [
      {
        es: "Despuntá las flores para que siga dando hojas.",
        en: "Pinch off flowers so it keeps making leaves.",
      },
      {
        es: "No tolera heladas ni noches frías.",
        en: "It can't take frost or cold nights.",
      },
    ],
  },
  {
    id: "oregano",
    perennial: true,
    kitchen: "oreganoGuide",
    name: { es: "Orégano", en: "Oregano" },
    aliases: ["oregano"],
    group: "herb",
    family: "lamiaceae",
    season: "cool",
    propagation: "plug",
    days: 90,
    nurseryDays: 45,
    spacing: { plant: 30, row: 40 },
    depth: 0.5,
    sun: "full",
    seedYears: 3,
    windows: { nursery: [8, 9], transplant: [3, 4, 9, 10] },
    companions: ["tomato", "pepper", "eggplant"],
    avoid: [],
    tips: [
      {
        es: "Es perenne: una planta dura varios años.",
        en: "It's perennial: one plant lasts several years.",
      },
      {
        es: "Le sobra el agua más que le falta. Regá cuando la tierra esté seca.",
        en: "Too much water hurts it more than too little. Water when the soil is dry.",
      },
      {
        es: "Se multiplica fácil dividiendo la mata en otoño.",
        en: "It's easy to multiply by dividing the clump in autumn.",
      },
    ],
  },
  {
    id: "rosemary",
    perennial: true,
    kitchen: "rosemaryGuide",
    name: { es: "Romero", en: "Rosemary" },
    aliases: ["rosemary"],
    group: "herb",
    family: "lamiaceae",
    season: "cool",
    propagation: "cutting",
    days: 120,
    spacing: { plant: 60, row: 80 },
    depth: 0,
    sun: "full",
    windows: { transplant: [3, 4, 9, 10] },
    companions: ["cabbage", "carrot", "bean"],
    avoid: [],
    tips: [
      {
        es: "Es un arbusto perenne. Elegí un lugar definitivo con sol.",
        en: "It's a perennial shrub. Pick a permanent sunny spot.",
      },
      {
        es: "Un esqueje de 10 cm en arena húmeda enraíza en pocas semanas.",
        en: "A 10 cm cutting in moist sand roots in a few weeks.",
      },
      {
        es: "No tolera el encharcamiento.",
        en: "It can't stand waterlogged soil.",
      },
    ],
  },
  {
    id: "strawberry",
    perennial: true,
    name: { es: "Frutilla", en: "Strawberry" },
    aliases: ["strawberry", "fresa"],
    group: "fruit",
    family: "rosaceae",
    season: "cool",
    propagation: "plug",
    days: 180,
    spacing: { plant: 30, row: 40 },
    depth: 0,
    sun: "full",
    windows: { transplant: [3, 4, 8, 9] },
    companions: ["lettuce", "spinach", "garlic", "onion"],
    avoid: ["cabbage", "broccoli", "cauliflower"],
    tips: [
      {
        es: "Plantá con la corona a ras del suelo, ni enterrada ni al aire.",
        en: "Plant with the crown level with the soil, not buried and not exposed.",
      },
      {
        es: "Un mulch de paja mantiene los frutos limpios y secos.",
        en: "Straw mulch keeps fruit clean and dry.",
      },
      {
        es: "Los estolones dan plantas nuevas para el año siguiente.",
        en: "Runners give new plants for next year.",
      },
    ],
  },
  {
    id: "calendula",
    name: { es: "Caléndula", en: "Calendula" },
    aliases: ["calendula", "caléndula", "pot marigold"],
    group: "ornamental",
    family: "asteraceae",
    season: "cool",
    propagation: "directSeed",
    days: 60,
    spacing: { plant: 30, row: 30 },
    depth: 1,
    sun: "full",
    seedYears: 3,
    windows: { direct: [3, 4, 8, 9] },
    companions: ["tomato", "lettuce", "cabbage"],
    avoid: [],
    tips: [
      {
        es: "Atrae insectos que ayudan a la huerta. Sembrala en los bordes.",
        en: "It draws helpful insects. Sow it along the edges.",
      },
    ],
  },
  {
    id: "marigold",
    name: { es: "Copete (tagetes)", en: "Marigold" },
    aliases: ["copete", "tagetes", "marigold", "clavel moro"],
    group: "ornamental",
    family: "asteraceae",
    season: "warm",
    propagation: "directSeed",
    days: 60,
    spacing: { plant: 25, row: 30 },
    depth: 1,
    sun: "full",
    seedYears: 2,
    windows: { direct: [9, 10, 11] },
    companions: ["tomato", "pepper", "eggplant", "squash", "potato"],
    avoid: [],
    tips: [
      {
        es: "Entre tomates y zapallos ayuda a atraer polinizadores.",
        en: "Between tomatoes and squash it helps draw pollinators.",
      },
    ],
  },
];

/** Nombres que no están en la guía pero que la guía usa en "evitar". */
const extraNames: Record<string, Text> = {
  fennel: { es: "Hinojo", en: "Fennel" },
  dill: { es: "Eneldo", en: "Dill" },
};

export function cropName(id: string, locale: Locale) {
  return (
    crops.find((c) => c.id === id)?.name[locale] ??
    extraNames[id]?.[locale] ??
    id
  );
}

function normalize(value: string) {
  return value.trim().toLocaleLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "");
}

/** Encuentra el cultivo de la guía a partir del texto libre de la especie. */
export function findCrop(species: string): Crop | undefined {
  const key = normalize(species);
  if (!key) return undefined;
  const names = (c: Crop) =>
    [c.name.es, c.name.en, ...c.aliases].map(normalize);
  return (
    crops.find((c) => names(c).includes(key)) ??
    crops
      .map((c) => ({
        c,
        hit: names(c)
          .filter((n) => key.startsWith(n + " "))
          .sort((a, b) => b.length - a.length)[0],
      }))
      .filter((x) => x.hit)
      .sort((a, b) => b.hit!.length - a.hit!.length)[0]?.c
  );
}

export type WindowBasis = "reference" | "adapted" | "temperate";

/**
 * Ventanas del cultivo en una región.
 * - reference: calendario de ProHuerta para AMBA / Pampa húmeda, o una ventana regional propia.
 * - adapted: Patagonia y NEA, corridas por tipo de cultivo (ver comentario del archivo).
 * - temperate: Cuyo y NOA usan el calendario templado tal cual.
 */
export function cropWindows(
  crop: Crop,
  region: string,
): { windows: Windows; basis: WindowBasis } {
  const own = crop.regional?.[region];
  if (region === regions[0])
    return { windows: crop.windows, basis: "reference" };
  if (own) return { windows: own, basis: "adapted" };
  if (region === "Patagonia")
    return { windows: patagonia(crop), basis: "adapted" };
  if (region === "NEA") return { windows: nea(crop), basis: "adapted" };
  return { windows: crop.windows, basis: "temperate" };
}

// Patagonia: heladas hasta noviembre. Lo cálido va bajo cubierta en primavera y afuera en
// noviembre-diciembre. Lo fresco se siembra de primavera a fin de verano.
function patagonia(crop: Crop): Windows {
  const has = (k: WindowKind) => Boolean(crop.windows[k]?.length);
  if (crop.season === "warm")
    return {
      ...(has("nursery") ? { nursery: [9, 10] } : {}),
      ...(has("transplant") ? { transplant: [11, 12] } : {}),
      ...(has("direct") ? { direct: [11, 12] } : {}),
    };
  return {
    ...(has("direct") ? { direct: [9, 10, 11, 12, 1, 2] } : {}),
    ...(has("nursery") ? { nursery: [8, 9, 10, 11, 12, 1] } : {}),
    ...(has("transplant") ? { transplant: [10, 11, 12, 1, 2] } : {}),
  };
}

// NEA: casi sin heladas y verano muy caluroso. Lo cálido arranca antes (fin de invierno) y lo
// fresco queda para otoño e invierno.
function nea(crop: Crop): Windows {
  const has = (k: WindowKind) => Boolean(crop.windows[k]?.length);
  if (crop.season === "warm")
    return {
      ...(has("nursery") ? { nursery: [6, 7, 8] } : {}),
      ...(has("transplant") ? { transplant: [8, 9] } : {}),
      ...(has("direct") ? { direct: [8, 9, 10] } : {}),
    };
  return {
    ...(has("direct") ? { direct: [3, 4, 5, 6, 7] } : {}),
    ...(has("nursery") ? { nursery: [2, 3, 4, 5, 6] } : {}),
    ...(has("transplant") ? { transplant: [4, 5, 6, 7, 8] } : {}),
  };
}

/** Cultivos con alguna ventana de siembra o trasplante en el mes, agrupados por tipo. */
export function cropsForMonth(region: string, month: number) {
  const result: Record<WindowKind, Crop[]> = {
    direct: [],
    nursery: [],
    transplant: [],
  };
  for (const crop of crops) {
    const { windows } = cropWindows(crop, region);
    for (const kind of windowKinds)
      if (windows[kind]?.includes(month)) result[kind].push(crop);
  }
  return result;
}

/** Plantas que entran en una parcela con la distancia de la guía (prueba las dos orientaciones). */
export function suggestedPlants(crop: Crop, width: number, length: number) {
  const fit = (a: number, b: number) =>
    Math.max(1, Math.floor(a / crop.spacing.plant)) *
    Math.max(1, Math.floor(b / crop.spacing.row));
  return Math.max(fit(width, length), fit(length, width));
}

/**
 * Cada cuántos días conviene sembrar otra tanda. Usa el dato de la guía; si no lo tiene, sugiere
 * 15 días para los cultivos rápidos de hoja o raíz y 21 para el resto de los de siembra directa.
 * Devuelve undefined en las permanentes y en lo que va por almácigo y trasplante.
 */
export function successionDays(crop: Crop): number | undefined {
  if (crop.succession) return crop.succession;
  if (crop.perennial || crop.propagation !== "directSeed") return undefined;
  return crop.days <= 60 && (crop.group === "leaf" || crop.group === "root") ? 15 : 21;
}

/** Meses en que la guía marca siembra directa (o almácigo) en la región. */
export function sowingMonths(crop: Crop, region: string): number[] {
  const { windows } = cropWindows(crop, region);
  return [...new Set([...(windows.direct ?? []), ...(windows.nursery ?? [])])].sort((a, b) => a - b);
}
