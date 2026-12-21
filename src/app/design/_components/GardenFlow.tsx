"use client";
import { App, Flex, Tag, theme } from "antd";
import dayjs from "dayjs";
import { Flower2, Sprout } from "lucide-react";
import { useState } from "react";
import { ActionGrid, DueTag, GardenMap, PhotoCover, SeasonBar } from "@/components/ui";
import { GardenLibrary } from "@/features/garden/components/GardenLibrary";
import { RoutineRows } from "@/features/garden/components/RoutineRows";
import { ACTION_META, GardenContext, type GardenUI } from "@/features/garden/components/shared";
import type { GardenRow, Routine } from "@/features/garden/domain";
import { regions } from "@/features/garden/domain";
import { useT } from "@/i18n";
import { DemoBlock } from "./DemoBlock";

const day = (offset: number) => dayjs().add(offset, "day").format("YYYY-MM-DD");
const meta = { createdBy: "demo", createdAt: 0 };

/** Una casa de ejemplo: un cajón de rabanitos escalonado, una maceta de albahaca y el césped. */
function sampleGarden(): GardenRow[] {
  return [
    { ...meta, id: "box", kind: "bed", name: "Cajón de rabanitos", areaType: "planter", x: 0, y: 0, width: 0, length: 0, sun: 0, soil: "" },
    { ...meta, id: "pot", kind: "bed", name: "Maceta del balcón", areaType: "pot", x: 0, y: 0, width: 0, length: 0, sun: 0, soil: "" },
    { ...meta, id: "lawn", kind: "bed", name: "Césped del fondo", areaType: "lawn", x: 0, y: 0, width: 600, length: 400, sun: 8, soil: "" },
    { ...meta, id: "sow", kind: "routine", parent: "box", task: "sow", species: "Rabanito", every: 15, since: day(-15) },
    { ...meta, id: "water", kind: "routine", parent: "pot", task: "water", every: 2, since: day(-4) },
    { ...meta, id: "mow", kind: "routine", parent: "lawn", task: "mow", every: 7, since: day(-4) },
  ];
}

function RoutineDemo() {
  const { message } = App.useApp();
  const t = useT();
  const [rows] = useState(sampleGarden);
  const nothing = () => message.info(t("garden.routineDone"));
  const ui: GardenUI = {
    rows,
    region: regions[0],
    manage: true,
    helper: false,
    openDetail: () => {},
    addPlant: () => {},
    editPlant: () => {},
    addPlace: () => {},
    editPlace: () => {},
    addRoutine: () => {},
    editRoutine: () => {},
    record: () => {},
    move: () => {},
    stage: () => {},
    activity: () => {},
    water: () => {},
    done: nothing,
    snooze: () => {},
    addSupply: () => {},
    openCrop: () => {},
    run: async (fn) => fn(),
  };
  return (
    <GardenContext.Provider value={ui}>
      <RoutineRows routines={rows.filter((r): r is GardenRow<Routine> => r.kind === "routine")} showTarget />
    </GardenContext.Provider>
  );
}

export function GardenFlow() {
  const { message } = App.useApp();
  const [selected, select] = useState("a");
  const t = useT();
  const { token } = theme.useToken();
  return (
    <>
      <DemoBlock
        id="flujo-huerta"
        title="GardenMap"
        description="Canteros y sectores de jardín a escala en centímetros. Se pueden seleccionar con un toque o con el teclado."
        code="<GardenMap plots={sectores} selected={id} onSelect={seleccionar} label={titulo} />"
      >
        <GardenMap
          selected={selected}
          onSelect={select}
          label={t("garden.map")}
          plots={[
            {
              id: "a",
              name: "Cantero norte",
              areaType: "bed",
              x: 0,
              y: 0,
              width: 100,
              length: 200,
            },
            {
              id: "b",
              name: "Cantero sur",
              areaType: "bed",
              x: 120,
              y: 0,
              width: 100,
              length: 160,
            },
            {
              id: "c",
              name: "Césped fondo",
              areaType: "lawn",
              x: 240,
              y: 0,
              width: 250,
              length: 200,
            },
          ]}
        />
      </DemoBlock>
      <DemoBlock
        id="season-bar"
        title="SeasonBar"
        description="Calendario de doce meses por tarea: siembra directa, almácigo y trasplante. Resalta el mes actual y cada celda dice su mes a los lectores de pantalla."
        code='<SeasonBar label={titulo} current={mes} segments={[{ key: "direct", label: "Siembra directa", months: [2, 3, 8, 9], color: "green" }]} />'
      >
        <SeasonBar
          label={t("garden.yearView")}
          current={new Date().getMonth() + 1}
          segments={[
            {
              key: "nursery",
              label: t("garden.kindNursery"),
              months: [7, 8, 9],
              color: "gold",
            },
            {
              key: "transplant",
              label: t("garden.kindTransplant"),
              months: [10, 11],
              color: "blue",
            },
            {
              key: "direct",
              label: t("garden.kindDirect"),
              months: [2, 3, 4, 8, 9, 10],
              color: "green",
            },
          ]}
        />
      </DemoBlock>
      <DemoBlock
        id="due-tag"
        title="DueTag"
        description="Cuándo toca algo que se repite: atrasado en rojo, hoy en dorado y los próximos días en neutro. Hace pop al cambiar."
        code="<DueTag inDays={nextDue(rutina, filas, hoy).inDays} />"
      >
        <Flex gap={token.marginXS} wrap>
          <DueTag inDays={-2} />
          <DueTag inDays={0} />
          <DueTag inDays={3} />
        </Flex>
      </DemoBlock>
      <DemoBlock
        id="photo-cover"
        title="PhotoCover"
        description="Portada de la ficha de un lugar o una planta. La foto se funde con la página y el nombre y el estado van encima, con un halo para leerse sobre cualquier foto. Entra con un zoom suave y tocarla la abre completa. Sin foto, se llena con el color y el ícono, así ninguna ficha queda vacía. La foto es la elegida con Usar de portada o, si no, la última de la bitácora."
        code={'<PhotoCover src={url} alt={t("garden.coverAlt", { name })} icon={Flower2} title={name} subtitle="Adentro de: Macetero del balcón" tags={<DueTag inDays={0} />} onOpen={abrir} />'}
      >
        <Flex vertical gap={token.margin}>
          <PhotoCover
            src="/demo-garden/macetero.webp"
            alt={t("garden.coverAlt", { name: "Macetero del balcón" })}
            icon={Flower2}
            title="Macetero del balcón"
            subtitle="3 macetas · albahaca, perejil y romero"
            tags={<><DueTag inDays={0} /><Tag>Macetero</Tag></>}
          />
          <PhotoCover
            alt={t("garden.coverAlt", { name: "Maceta de menta" })}
            icon={Sprout}
            color="cyan"
            title="Maceta de menta"
            subtitle="Sin fotos todavía"
            tags={<DueTag inDays={2} />}
          />
        </Flex>
      </DemoBlock>
      <DemoBlock
        id="garden-actions"
        title="ActionGrid"
        description="Acciones de la huerta con el mismo acceso desde Hoy, Espacios y Plantas. Se puede cambiar el destino antes de guardar."
        code="<ActionGrid items={acciones} onChoose={elegir} />"
      >
        <ActionGrid
          items={([ "water", "photo", "prune", "note" ] as const).map((key) => ({
            key, ...ACTION_META[key], label: t(`garden.did.${key}`),
          }))}
          onChoose={(key) => message.info(t(`garden.did.${key}`))}
        />
      </DemoBlock>
      <DemoBlock
        id="huerta-para-hacer"
        title="Para hacer en la huerta"
        description="Rutinas de cada lugar o planta ordenadas por cuándo tocan. Hecho anota en un toque (sembrar otra tanda crea la siembra) y el menú pospone. Cajón de rabanitos con siembra escalonada cada 15 días."
        code="<RoutineRows routines={rutinas} showTarget />"
      >
        <RoutineDemo />
      </DemoBlock>
      <DemoBlock
        id="biblioteca-huerta"
        title={t("garden.library")}
        description={t("garden.guideFilter")}
        code="<GardenLibrary rows={[]} manage={false} edit={() => {}} />"
      >
        <GardenLibrary rows={[]} manage={false} edit={() => {}} />
      </DemoBlock>
    </>
  );
}
