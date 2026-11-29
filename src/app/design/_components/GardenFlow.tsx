"use client";
import { useState } from "react";
import { GardenMap } from "@/components/ui";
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
            { id: "a", name: "Cantero norte", areaType: "bed", x: 0, y: 0, width: 100, length: 200 },
            { id: "b", name: "Cantero sur", areaType: "bed", x: 120, y: 0, width: 100, length: 160 },
            { id: "c", name: "Césped fondo", areaType: "lawn", x: 240, y: 0, width: 250, length: 200 },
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
