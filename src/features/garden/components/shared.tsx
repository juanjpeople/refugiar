"use client";

import {
  ArrowRightLeft,
  Bug,
  Camera,
  Droplets,
  Fence,
  FlaskConical,
  Flower2,
  Grid2x2,
  Leaf,
  ListChecks,
  NotebookPen,
  Rows3,
  Scissors,
  SprayCan,
  Sprout,
  Trees,
  Utensils,
  type LucideIcon,
} from "lucide-react";
import { Button, Flex, Select, theme } from "antd";
import { createContext, useContext } from "react";
import { IconTile } from "@/components/ui";
import { useObjectUrl, usePhoto } from "@/features/media/hooks";
import { useI18n } from "@/i18n";
import type { MessageKey } from "@/i18n";
import type { AppearanceColor } from "@/lib/appearance";
import type { Crop } from "../crops";
import { ancestors, type Action, type AreaType, type Bed, type GardenRow, type Lot, type Routine, type SupplyCategory, type Task } from "../domain";
import type { Editor } from "./RecordForm";

export const PLACE_META: Record<AreaType, { icon: LucideIcon; color: AppearanceColor; label: MessageKey; hint: MessageKey }> = {
  pot: { icon: Flower2, color: "green", label: "garden.places.pot", hint: "garden.placeHints.pot" },
  planter: { icon: Rows3, color: "lime", label: "garden.places.planter", hint: "garden.placeHints.planter" },
  bed: { icon: Fence, color: "green", label: "garden.places.bed", hint: "garden.placeHints.bed" },
  lawn: { icon: Leaf, color: "lime", label: "garden.places.lawn", hint: "garden.placeHints.lawn" },
  orchard: { icon: Trees, color: "green", label: "garden.places.orchard", hint: "garden.placeHints.orchard" },
  tray: { icon: Grid2x2, color: "gold", label: "garden.places.tray", hint: "garden.placeHints.tray" },
};

export const TASK_META: Record<Task, { icon: LucideIcon; color: AppearanceColor; label: MessageKey }> = {
  water: { icon: Droplets, color: "blue", label: "garden.task.water" },
  fertilize: { icon: FlaskConical, color: "gold", label: "garden.task.fertilize" },
  treat: { icon: SprayCan, color: "red", label: "garden.task.treat" },
  mow: { icon: Scissors, color: "green", label: "garden.task.mow" },
  prune: { icon: Scissors, color: "purple", label: "garden.task.prune" },
  sow: { icon: Sprout, color: "green", label: "garden.task.sow" },
  other: { icon: ListChecks, color: "geekblue", label: "garden.task.other" },
};

export const ACTION_META: Record<Action, { icon: LucideIcon; color: AppearanceColor }> = {
  water: { icon: Droplets, color: "blue" },
  mow: { icon: Scissors, color: "green" },
  apply: { icon: FlaskConical, color: "gold" },
  photo: { icon: Camera, color: "geekblue" },
  pick: { icon: Utensils, color: "green" },
  taste: { icon: Utensils, color: "green" },
  pest: { icon: Bug, color: "red" },
  prune: { icon: Scissors, color: "purple" },
  thin: { icon: Sprout, color: "lime" },
  note: { icon: NotebookPen, color: "geekblue" },
  move: { icon: ArrowRightLeft, color: "cyan" },
};

export const CATEGORY_COLOR: Record<SupplyCategory, AppearanceColor> = {
  fertilizer: "gold",
  insecticide: "red",
  fungicide: "volcano",
  herbicide: "orange",
  substrate: "green",
  amendment: "lime",
  other: "geekblue",
};

export function placeMeta(areaType: AreaType | undefined) {
  return PLACE_META[areaType ?? "bed"] ?? PLACE_META.bed;
}

/**
 * Miniatura de foto de una planta o lugar. Si todavía no hay foto (o no cargó),
 * cae con naturalidad en el IconTile del sistema visual.
 */
export function GardenThumb({
  photoId,
  alt,
  icon,
  color,
  size,
  solid,
}: {
  photoId?: string;
  alt: string;
  icon: LucideIcon;
  color?: AppearanceColor;
  size: number;
  solid?: boolean;
}) {
  const { token } = theme.useToken();
  const thumb = usePhoto(photoId, "thumb");
  const url = useObjectUrl(thumb, photoId ? photoId + ":thumb" : "");
  if (!url) return <IconTile icon={icon} color={color} size={size} solid={solid} />;
  return (
    <img
      src={url}
      alt={alt}
      width={size}
      height={size}
      style={{
        width: size,
        height: size,
        flexShrink: 0,
        objectFit: "cover",
        borderRadius: token.borderRadiusLG,
        border: `${token.lineWidth}px solid ${token.colorBorderSecondary}`,
        display: "block",
      }}
    />
  );
}

export function plantName(lot: Pick<Lot, "species" | "variety">) {
  return [lot.species, lot.variety].filter(Boolean).join(" · ");
}

/** "Balcón › Macetero › Maceta 1": el lugar con los que lo contienen. */
export function placePath(rows: GardenRow[], id: string) {
  const place = rows.find((r): r is GardenRow<Bed> => r.kind === "bed" && r.id === id);
  if (!place) return "";
  return [...ancestors(rows, id)].reverse().map((p) => p.name).concat(place.name).join(" › ");
}

/** Lugares para elegir, ordenados por su ruta. `exclude` saca un lugar y todo lo que tiene adentro. */
export function placeOptions(rows: GardenRow[], exclude?: string) {
  return rows
    .filter((r): r is GardenRow<Bed> => r.kind === "bed")
    .filter((p) => !exclude || (p.id !== exclude && !ancestors(rows, p.id).some((a) => a.id === exclude)))
    .map((p) => ({ value: p.id, label: placePath(rows, p.id) }))
    .sort((a, b) => a.label.localeCompare(b.label));
}

/** Nombre de lo que cuida una rutina: el lugar o la planta (con su lugar). */
export function targetName(rows: GardenRow[], id: string) {
  const row = rows.find((r) => r.id === id);
  if (row?.kind === "bed") return row.name;
  if (row?.kind === "lot") {
    const place = rows.find((r) => r.id === row.parent);
    return [plantName(row), place?.kind === "bed" ? place.name : ""].filter(Boolean).join(" · ");
  }
  return "";
}

/** Nombre corto de los meses de una rutina: "sep a mar" si son seguidos, o la lista. */
export function monthsLabel(months: number[] | undefined, locale: string, range: (from: string, to: string) => string) {
  if (!months?.length || months.length === 12) return "";
  const name = (m: number) => new Date(2020, m - 1, 1).toLocaleString(locale, { month: "short" }).replace(".", "");
  const set = new Set(months);
  // Busca el comienzo de la tira (un mes cuyo anterior no está) y comprueba que sean seguidos.
  const start = months.find((m) => !set.has(m === 1 ? 12 : m - 1));
  if (start) {
    let end = start;
    let length = 1;
    while (set.has(end === 12 ? 1 : end + 1) && length < 12) {
      end = end === 12 ? 1 : end + 1;
      length++;
    }
    if (length === months.length) return range(name(start), name(end));
  }
  return [...months].sort((a, b) => a - b).map(name).join(", ");
}

export interface PlantPrefill {
  species?: string;
  placeId?: string;
  lifecycle?: "seasonal" | "perennial";
  /** Abre con la siembra continua activada. */
  continuous?: boolean;
  /** Sobre del banco de semillas del que sale. */
  packet?: string;
}

/** Lo que cualquier parte de Huerta puede pedirle a la página: abrir fichas, formularios y acciones. */
export interface GardenUI {
  rows: GardenRow[];
  region: string;
  /** Adulto que cuida la huerta. */
  manage: boolean;
  /** Integrante infantil con permiso para riegos y fotos. */
  helper: boolean;
  openDetail: (id: string) => void;
  addPlant: (prefill?: PlantPrefill) => void;
  editPlant: (id: string) => void;
  addPlace: (prefill?: { within?: string; areaType?: AreaType }) => void;
  editPlace: (id: string) => void;
  addRoutine: (parent: string, preset?: Partial<Routine>) => void;
  editRoutine: (id: string) => void;
  record: (editor: Editor, parentId: string, options?: { id?: string; prefill?: Record<string, unknown> }) => void;
  move: (lotId: string) => void;
  /** Mover una maceta, un macetero o un almácigo a otro lugar. */
  movePlace: (placeId: string) => void;
  /** Anotar algo en un toque: qué se hizo y dónde. */
  log: (parentId?: string) => void;
  stage: (lotId: string) => void;
  water: (parentId: string) => void;
  done: (routine: GardenRow<Routine>) => void;
  snooze: (routine: GardenRow<Routine>, days: number) => void;
  addSupply: (id?: string) => void;
  openCrop: (crop: Crop) => void;
  run: <T>(fn: () => Promise<T>, silent?: boolean) => Promise<T | undefined>;
}

export const GardenContext = createContext<GardenUI | null>(null);

export function useGardenUI() {
  const ui = useContext(GardenContext);
  if (!ui) throw new Error("GardenContext");
  return ui;
}

/** Semillas que quedan en un sobre: lo cargado menos lo usado en siembras. */
export function packetLeft(rows: GardenRow[], packetId: string) {
  const packet = rows.find((r) => r.id === packetId);
  if (packet?.kind !== "packet") return 0;
  const used = rows.reduce((n, r) => n + (r.kind === "lot" && r.packet === packetId ? (r.used ?? 0) : 0), 0);
  return Math.max(0, packet.count - used);
}

/** Opciones de meses para elegir en qué época se repite algo. */
export function monthOptions(locale: string) {
  return Array.from({ length: 12 }, (_, i) => ({
    value: i + 1,
    label: new Date(2020, i, 1).toLocaleString(locale, { month: "long" }),
  }));
}

const WARM = [9, 10, 11, 12, 1, 2, 3];
const COOL = [3, 4, 5, 6, 7, 8];

/**
 * Meses en que se repite algo. Vacío = todo el año. Atajos para la época cálida, la fresca y,
 * si hay cultivo de la guía, sus meses de siembra.
 */
export function MonthsInput({
  value,
  onChange,
  guide,
}: {
  value?: number[];
  onChange?: (months: number[]) => void;
  guide?: number[];
}) {
  const { t, locale } = useI18n();
  const { token } = theme.useToken();
  const same = (months: number[]) =>
    (value ?? []).length === months.length && months.every((m) => value?.includes(m));
  const presets = [
    { key: "all", months: [] as number[], label: t("garden.monthsAll") },
    { key: "warm", months: WARM, label: t("garden.monthsWarm") },
    { key: "cool", months: COOL, label: t("garden.monthsCool") },
    ...(guide?.length ? [{ key: "guide", months: guide, label: t("garden.monthsGuide") }] : []),
  ];
  return (
    <Flex vertical gap={token.marginXS}>
      <Flex gap={token.marginXS} wrap>
        {presets.map((preset) => (
          <Button
            key={preset.key}
            size="small"
            type={same(preset.months) ? "primary" : "default"}
            onClick={() => onChange?.(preset.months)}
          >
            {preset.label}
          </Button>
        ))}
      </Flex>
      <Select
        mode="multiple"
        allowClear
        value={value ?? []}
        onChange={(months: number[]) => onChange?.([...months].sort((a, b) => a - b))}
        placeholder={t("garden.monthsAll")}
        options={monthOptions(locale)}
        aria-label={t("garden.months")}
      />
    </Flex>
  );
}
