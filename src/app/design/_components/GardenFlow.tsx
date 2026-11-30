"use client";
import { useState } from "react";
import { GardenMap, SeasonBar } from "@/components/ui";
import { GardenLibrary } from "@/features/garden/components/GardenLibrary";
import { useT } from "@/i18n";
import { DemoBlock } from "./DemoBlock";

export function GardenFlow() {
  const [selected, select] = useState("a");
  const t = useT();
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
