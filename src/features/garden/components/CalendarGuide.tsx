"use client";

import { Button, Card, Flex, Select, Typography, theme } from "antd";
import { useState } from "react";
import { useI18n } from "@/i18n";
import type { MessageKey } from "@/i18n";

import { regions, type GardenRow, type SowingWindow } from "../domain";
const guides: { region: string; months: number[]; key: MessageKey; source: string }[] = [
  {
    region: regions[0],
    months: [2, 3, 4, 5, 6, 9, 10, 11, 12],
    key: "garden.ambaGuide",
    source: "https://www.argentina.gob.ar/sites/default/files/planifica_tu_huerta.pdf",
  },
  {
    region: regions[0],
    months: [2, 3, 9, 10],
    key: "garden.parsleyGuide",
    source: "https://www.argentina.gob.ar/sites/default/files/planifica_tu_huerta.pdf",
  },
  {
    region: regions[0],
    months: [7, 8],
    key: "garden.pepperGuide",
    source: "https://www.argentina.gob.ar/sites/default/files/planifica_tu_huerta.pdf",
  },
  {
    region: "NOA",
    months: [4],
    key: "garden.jujuyGuide",
    source:
      "https://www.sansalvadordejujuy.gob.ar/la-municipalidad-desde-el-3-de-abril-entregara-semillas-de-estacion/",
  },
  {
    region: "Cuyo",
    months: [3, 4, 5, 8, 9, 10, 11],
    key: "garden.lettuceGuide",
    source: "https://www.cooperadoraintalaconsulta.com.ar/productos/semillas-para-huerta-primavera-verano/",
  },
  {
    region: "Patagonia",
    months: [10],
    key: "garden.esquelGuide",
    source: "https://www.argentina.gob.ar/node/349900",
  },
  {
    region: "NOA",
    months: [7, 8, 9, 10],
    key: "garden.noaGuide",
    source: "https://www.argentina.gob.ar/node/393611",
  },
  {
    region: "NEA",
    months: [9, 10],
    key: "garden.neaGuide",
    source: "https://agro.misiones.gob.ar/wp-content/uploads/2018/06/Guia-cultivo-anana-1.pdf",
  },
  {
    region: "Patagonia",
    months: [7, 8],
    key: "garden.patGuide",
    source:
      "https://www.argentina.gob.ar/noticias/pautas-para-disenar-una-huerta-en-la-patagonia-cordillerana",
  },
  {
    region: "Cuyo",
    months: [3, 4],
    key: "garden.cuyoGuide",
    source: "https://www.mendoza.gov.ar/wp-content/uploads/sites/7/2020/12/Huerta-Organica.pdf",
  },
];

const frost = [
  { station: "Ezeiza", period: "1956–2012", first: "05-29", last: "09-08" },
  { station: "Mendoza", period: "1960–2012", first: "05-31", last: "08-27" },
  { station: "Esquel", period: "1961–2012", first: "03-04", last: "11-22" },
  { station: "Salta", period: "1950–2012", first: "06-02", last: "09-03" },
  { station: "Corrientes", period: "1962–2012", first: "07-15", last: "07-15" },
];

export function CalendarGuide({
  region = regions[0],
  windows,
  edit,
  manage,
  save,
}: {
  region?: string;
  windows: GardenRow<SowingWindow>[];
  edit: (id?: string) => void;
  manage: boolean;
  save: (region: string) => void;
}) {
  const { t, locale } = useI18n();
  const { token } = theme.useToken();
  const [month, setMonth] = useState(new Date().getMonth() + 1);
  const station = frost[regions.indexOf(region)];
  const day = (value: string) =>
    new Date("2000-" + value + "T12:00:00").toLocaleDateString(locale, { month: "short", day: "numeric" });
  const localWindows = windows.filter((w) => w.region === region && w.months.includes(month));
  const visible = guides.filter((g) => g.region === region && g.months.includes(month));
  return (
    <Card title={t("garden.settings")}>
      <Flex vertical gap={token.margin}>
        <Select
          aria-label={t("garden.region")}
          value={region}
          disabled={!manage}
          onChange={save}
          options={regions.map((value) => ({ value, label: value }))}
        />
        <Select
          aria-label={t("garden.month")}
          value={month}
          onChange={setMonth}
          options={Array.from({ length: 12 }, (_, i) => ({
            value: i + 1,
            label: new Date(2020, i, 1).toLocaleString(locale, { month: "long" }),
          }))}
        />
        {manage && <Button onClick={() => edit()}>{t("garden.window")}</Button>}
        {localWindows.map((w) => (
          <Card
            size="small"
            key={w.id}
            title={[w.species, w.variety].filter(Boolean).join(" · ")}
            extra={manage && <Button onClick={() => edit(w.id)}>{t("garden.edit")}</Button>}
          >
            <p>
              {w.place} · {t(`garden.${w.method}`)}
            </p>
            <p>{w.instructions}</p>
          </Card>
        ))}
        {visible.map((g) => (
          <div key={g.key}>
            <p>{t(g.key)}</p>
            <Typography.Link href={g.source} target="_blank" rel="noreferrer">
              {t("garden.source")}
            </Typography.Link>
          </div>
        ))}
        {station && (
          <Typography.Paragraph>
            {t("garden.frost", {
              station: station.station,
              period: station.period,
              first: day(station.first),
              last: day(station.last),
            })}{" "}
            <Typography.Link
              href={`https://heladas.agro.uba.ar/${station.station.toLowerCase()}_aero_0.htm`}
              target="_blank"
              rel="noreferrer"
            >
              FAUBA
            </Typography.Link>
          </Typography.Paragraph>
        )}
        {!visible.length && !localWindows.length && <Typography.Text>{t("garden.unknown")}</Typography.Text>}
      </Flex>
    </Card>
  );
}
