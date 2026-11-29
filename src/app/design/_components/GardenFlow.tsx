"use client";
import { useState } from "react";
import { GardenMap } from "@/components/ui";
import { useT } from "@/i18n";
import { DemoBlock } from "./DemoBlock";

export function GardenFlow() {
  const [selected, select] = useState("a");
  const t = useT();
  return (
    <DemoBlock
      id="flujo-huerta"
      title="GardenMap"
      description="Canteros a escala en centímetros. Se pueden seleccionar con un toque o con el teclado."
      code="<GardenMap plots={canteros} selected={id} onSelect={seleccionar} label={titulo} />"
    >
      <GardenMap
        selected={selected}
        onSelect={select}
        label={t("garden.map")}
        plots={[
          { id: "a", name: "Cantero norte", x: 0, y: 0, width: 100, length: 200 },
          { id: "b", name: "Cantero sur", x: 130, y: 0, width: 100, length: 160 },
        ]}
      />
    </DemoBlock>
  );
}
