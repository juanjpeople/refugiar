/**
 * Dominio de inventarios: tipos, reglas y validación. Sin React ni base de datos,
 * así se puede usar igual en la UI, en los servicios y (a futuro) en el servidor.
 */
import { roundQuantity } from "./quantity";
import { ValidationError } from "@/lib/errors";

/** Las unidades se guardan con este identificador y se traducen al mostrarse (`inventory.units.<id>`). */
export const UNITS = ["unidades", "kg", "gr", "litros", "ml", "paquetes", "cajas", "metros"] as const;
export type Unit = (typeof UNITS)[number];

export function isUnit(value: string): value is Unit {
  return (UNITS as readonly string[]).includes(value);
}

/** Dónde está en una foto de su mueble o caja: un punto, de 0 a 1 desde arriba a la izquierda. */
export interface PhotoSpot {
  photoId: string;
  x: number;
  y: number;
}

export const TOOL_CATEGORIES = ["manual", "electric", "measuring", "safety", "accessory"] as const;
export type ToolCategory = (typeof TOOL_CATEGORIES)[number];

export const TOOL_STATUSES = ["available", "in_use", "maintenance", "broken"] as const;
export type ToolStatus = (typeof TOOL_STATUSES)[number];

export interface InventoryItem {
  id: string;
  name: string;
  /** Contenedor donde está guardado (heladera, alacena, caja…). */
  containerId: string;
  quantity: number;
  /** Por debajo de este valor, el ítem está en "stock bajo" (y a futuro va a la lista de compras). */
  minThreshold: number;
  unit: string;
  /** Si al quedar poco entra solo en "Para revisar" de la lista de compras. Sin definir = sí. */
  autoSuggest?: boolean;
  /** Herramientas y equipos: usarlos no descuenta unidades. Ausente = consumible. */
  reusable?: boolean;
  /** Código de barras del envase (EAN o UPC): al escanearlo otra vez, se suma a este. */
  barcode?: string;
  /** Fecha de vencimiento estimada en milisegundos (timestamp Unix). Opcional. */
  expiresAt?: number;
  /** El punto en la foto del mueble donde está guardado. Se borra al moverlo a otro lugar. */
  spot?: PhotoSpot;
  /** Foto principal del producto o herramienta. */
  coverPhotoId?: string;
  /** Clasificación técnica de herramientas del taller. */
  toolCategory?: ToolCategory;
  /** Estado operativo de la herramienta. */
  toolStatus?: ToolStatus;
  /** Marca y modelo (ej. Bosch GSB 13 RE). */
  brandModel?: string;
  /** Especificaciones técnicas (ej. 650W, mandril 13mm). */
  specs?: string;
  createdAt: number;
  updatedAt: number;
}

export type NewInventoryItem = Pick<InventoryItem, "name" | "quantity" | "unit" | "minThreshold" | "autoSuggest" | "reusable" | "barcode" | "expiresAt"> & Partial<Pick<InventoryItem, "coverPhotoId" | "toolCategory" | "toolStatus" | "brandModel" | "specs">>;

/** Campos editables de un producto. Cambiar `containerId` es moverlo de lugar. `spot: null` borra el punto. */
export type InventoryItemPatch = Partial<Pick<InventoryItem, "name" | "unit" | "minThreshold" | "containerId" | "autoSuggest" | "reusable" | "barcode" | "coverPhotoId" | "toolCategory" | "toolStatus" | "brandModel" | "specs">> & { spot?: PhotoSpot | null; expiresAt?: number | null };

export const INVENTORY_LIMITS = {
  nameMaxLength: 80,
  maxQuantity: 100_000,
} as const;

// --- Estado de stock ---------------------------------------------------------

export type StockStatus = "ok" | "low" | "empty";

/** Color semántico por estado. La etiqueta se traduce con `inventory.stock.<estado>`. */
export const STOCK_STATUS_META: Record<StockStatus, { color: "success" | "warning" | "error" }> = {
  ok: { color: "success" },
  low: { color: "warning" },
  empty: { color: "error" },
};

/**
 * Una herramienta o equipo (`reusable`) no se gasta: o lo tenés o no. Nunca está "bajo",
 * aunque tenga un mínimo cargado de antes.
 */
export function getStockStatus({ quantity, minThreshold, reusable }: Pick<InventoryItem, "quantity" | "minThreshold"> & Partial<Pick<InventoryItem, "reusable">>): StockStatus {
  if (quantity <= 0) return "empty";
  if (!reusable && quantity < minThreshold) return "low";
  return "ok";
}

/** ¿Va a "Para reponer"? Solo los insumos bajos o agotados: una pala o una pinza no se reponen. */
export function needsRestock(item: Pick<InventoryItem, "quantity" | "minThreshold" | "reusable">): boolean {
  return !item.reusable && getStockStatus(item) !== "ok";
}

/** ¿Se muestra en las listas? Lo que no tenés (cantidad 0) mete ruido salvo que el perfil pida verlo. */
export function isInStock(item: Pick<InventoryItem, "quantity">): boolean {
  return item.quantity > 0;
}

export interface InventorySummary {
  /** Insumos con cantidad: lo que se gasta y hoy está en casa. */
  supplies: number;
  /** Herramientas y equipos que tenés. */
  tools: number;
  /** Insumos por debajo del mínimo (todavía hay). */
  low: number;
  /** Insumos en 0. */
  empty: number;
}

/** Totales que importan: separa insumos de herramientas y no cuenta como faltante lo que no se repone. */
export function summarizeInventory(items: Pick<InventoryItem, "quantity" | "minThreshold" | "reusable">[]): InventorySummary {
  const summary: InventorySummary = { supplies: 0, tools: 0, low: 0, empty: 0 };
  for (const item of items) {
    if (item.reusable) {
      if (isInStock(item)) summary.tools++;
      continue;
    }
    const status = getStockStatus(item);
    if (status === "empty") summary.empty++;
    else summary.supplies++;
    if (status === "low") summary.low++;
  }
  return summary;
}

// --- Ritmo de uso ------------------------------------------------------------

/** Ventana del historial para calcular el ritmo de uso. */
export const USAGE_WINDOW_DAYS = 30;

export interface UsageForecast {
  /** Unidades usadas en la ventana. */
  used: number;
  /** Veces que se registró un uso. */
  times: number;
  /** Días que alcanza lo que queda a este ritmo. `null` si no se puede estimar. */
  daysLeft: number | null;
}

/**
 * Cuánto dura lo que queda al ritmo de los últimos 30 días. Sin usos no hay ritmo: no se inventa
 * un número. Con el primer uso de hace poco, el ritmo se mide desde ese día (no diluido en 30).
 */
export function forecastUsage(quantity: number, uses: { at: number; amount: number }[], now: number): UsageForecast {
  const DAY = 86_400_000;
  const since = now - USAGE_WINDOW_DAYS * DAY;
  const inWindow = uses.filter((use) => use.at >= since && use.at <= now && use.amount > 0);
  const used = inWindow.reduce((sum, use) => sum + use.amount, 0);
  if (!used) return { used: 0, times: 0, daysLeft: null };
  const first = Math.min(...inWindow.map((use) => use.at));
  // Al menos una semana de base: dos usos en un día no son "uno por hora".
  const days = Math.max(7, (now - first) / DAY);
  const perDay = used / days;
  return { used, times: inWindow.length, daysLeft: Math.floor(quantity / perDay) };
}

// --- Validación --------------------------------------------------------------

function isValidAmount(value: unknown): value is number {
  return typeof value === "number" && Number.isFinite(value) && value >= 0 && value <= INVENTORY_LIMITS.maxQuantity;
}

function parseName(input: string | undefined) {
  const name = input?.trim() ?? "";
  if (!name) throw new ValidationError("errors.validation.nameRequired");
  if (name.length > INVENTORY_LIMITS.nameMaxLength) {
    throw new ValidationError("errors.validation.nameTooLong", { max: INVENTORY_LIMITS.nameMaxLength });
  }
  return name;
}

/**
 * Código de barras de un envase: EAN-8, UPC-A (12), EAN-13 o GTIN-14, con su dígito verificador.
 * Una lectura con un dígito cambiado no pasa: así un escaneo dudoso no crea una cosa con otro código.
 */
export function isBarcode(value: unknown): value is string {
  if (typeof value !== "string" || !/^(\d{8}|\d{12,14})$/.test(value)) return false;
  const digits = [...value].map(Number);
  const check = digits.pop()!;
  const sum = digits.reverse().reduce((total, digit, index) => total + digit * (index % 2 === 0 ? 3 : 1), 0);
  return (10 - (sum % 10)) % 10 === check;
}

function parseBarcode(value: string | undefined): string | undefined {
  const code = value?.trim();
  if (!code) return undefined;
  if (!isBarcode(code)) throw new ValidationError("errors.validation.barcodeInvalid");
  return code;
}

function parseExpiresAt(value: unknown): number | undefined {
  if (value === undefined || value === null || value === "") return undefined;
  const num = typeof value === "number" ? value : Number(value);
  if (!Number.isFinite(num) || num <= 0) throw new ValidationError("errors.validation.dateInvalid");
  return Math.round(num);
}

export function parseSpot(spot: PhotoSpot): PhotoSpot {
  const inside = (value: unknown) => typeof value === "number" && Number.isFinite(value) && value >= 0 && value <= 1;
  if (!spot || typeof spot.photoId !== "string" || !spot.photoId || !inside(spot.x) || !inside(spot.y)) throw new ValidationError("errors.validation.spotInvalid");
  // Tres decimales alcanzan: es un punto en una foto, no una medida.
  return { photoId: spot.photoId, x: Math.round(spot.x * 1000) / 1000, y: Math.round(spot.y * 1000) / 1000 };
}

/** Normaliza y valida la entrada. Los formularios validan para UX; esto es lo que vale. */
export function parseNewInventoryItem(input: NewInventoryItem): NewInventoryItem {
  const name = parseName(input.name);
  if (!isValidAmount(input.quantity)) throw new ValidationError("errors.validation.quantityInvalid");
  if (!isValidAmount(input.minThreshold)) throw new ValidationError("errors.validation.minInvalid");
  if (!isUnit(input.unit)) throw new ValidationError("errors.validation.unitInvalid");
  return { name, quantity: roundQuantity(input.quantity), unit: input.unit, minThreshold: roundQuantity(input.minThreshold),
    ...(input.autoSuggest === undefined ? {} : { autoSuggest: !!input.autoSuggest }),
    ...(input.reusable === undefined ? {} : { reusable: !!input.reusable }),
    ...(parseBarcode(input.barcode) ? { barcode: parseBarcode(input.barcode) } : {}),
    ...(input.expiresAt ? { expiresAt: parseExpiresAt(input.expiresAt) } : {}) };
}

export function parseInventoryPatch(patch: InventoryItemPatch): InventoryItemPatch {
  const out: InventoryItemPatch = {};
  if (patch.name !== undefined) out.name = parseName(patch.name);
  if (patch.minThreshold !== undefined) {
    if (!isValidAmount(patch.minThreshold)) throw new ValidationError("errors.validation.minInvalid");
    out.minThreshold = roundQuantity(patch.minThreshold);
  }
  if (patch.unit !== undefined) {
    if (!isUnit(patch.unit)) throw new ValidationError("errors.validation.unitInvalid");
    out.unit = patch.unit;
  }
  if (patch.containerId !== undefined) out.containerId = patch.containerId;
  if (patch.autoSuggest !== undefined) out.autoSuggest = !!patch.autoSuggest;
  if (patch.reusable !== undefined) out.reusable = !!patch.reusable;
  if (patch.barcode !== undefined) out.barcode = parseBarcode(patch.barcode);
  if (patch.spot !== undefined) out.spot = patch.spot === null ? null : parseSpot(patch.spot);
  if (patch.expiresAt !== undefined) out.expiresAt = patch.expiresAt === null ? undefined : parseExpiresAt(patch.expiresAt);
  return out;
}

export type ExpirationStatus = "expired" | "soon" | "good" | "none";

/**
 * Calcula el estado de vencimiento de un producto según su fecha.
 * - expired: ya pasó la fecha.
 * - soon: vence en los próximos 7 días (incluyendo hoy).
 * - good: vence en más de 7 días.
 * - none: no tiene fecha de vencimiento configurada.
 */
export function getExpirationStatus(expiresAt?: number, now = Date.now()): ExpirationStatus {
  if (!expiresAt) return "none";
  if (expiresAt < now) return "expired";
  if (expiresAt - now <= 7 * 86_400_000) return "soon";
  return "good";
}

/** Días restantes hasta el vencimiento (positivo = faltan días, negativo = vencido hace N días). */
export function getExpirationDays(expiresAt: number, now = Date.now()): number {
  return Math.ceil((expiresAt - now) / 86_400_000);
}

// --- Consumo -----------------------------------------------------------------

export interface ConsumptionPlan {
  /** Cantidad que queda después de consumir. */
  quantity: number;
  /** Lo que de verdad se descontó (nunca más de lo que había). */
  consumed: number;
  /** Lo que faltó para cubrir el pedido (0 si alcanzó). */
  missing: number;
}

/** Cuánto se descuenta al consumir `amount`. Nunca deja negativos: si no alcanza, descuenta hasta 0. */
export function planConsumption(current: number, amount: number): ConsumptionPlan {
  if (!Number.isFinite(amount) || amount < 0.001 || amount > INVENTORY_LIMITS.maxQuantity) {
    throw new ValidationError("errors.validation.quantityInvalid");
  }
  const consumed = Math.min(current, amount);
  return { quantity: roundQuantity(current - consumed), consumed, missing: roundQuantity(amount - consumed) };
}
