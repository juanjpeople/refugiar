"use client";

import { Button, Card, Col, Flex, Input, Row, Select, Tag, Typography, theme } from "antd";
import { CalendarDays, Plus } from "lucide-react";
import { useState } from "react";
import { Callout, SeasonBar, SectionHeader } from "@/components/ui";
import { useI18n } from "@/i18n";
import type { MessageKey } from "@/i18n";
import type { Locale } from "@/i18n/config";
import { cropWindows, crops, cropsForMonth, findCrop, type Crop, type WindowKind } from "../crops";
import { CropSheet, seasonSegments } from "./CropCard";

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
  onSow,
}: {
  region?: string;
  /** Desde la ficha de un cultivo: anotar la siembra o empezar una siembra continua. */
  onSow?: (crop: Crop, continuous: boolean) => void;
  windows: GardenRow<SowingWindow>[];
  edit: (id?: string) => void;
  manage: boolean;
  save: (region: string) => void;
}) {
  const { t, locale } = useI18n();
  const { token } = theme.useToken();
  const [month, setMonth] = useState(new Date().getMonth() + 1);
  const [query, setQuery] = useState("");
  const [open, setOpen] = useState<Crop>();
  const lang = locale as Locale;
  const monthName = new Date(2020, month - 1, 1).toLocaleString(locale, { month: "long" });
  const sow = cropsForMonth(region, month);
  const basis = cropWindows(crops[0], region).basis;
  const q = query.trim();
  const listed = q
    ? crops.filter((c) => c === findCrop(q) || c.name[lang].toLocaleLowerCase().includes(q.toLocaleLowerCase()))
    : crops;
  const kindLabel: Record<WindowKind, MessageKey> = {
    direct: "garden.kindDirect",
    nursery: "garden.kindNursery",
    transplant: "garden.kindTransplant",
  };
  const station = frost[regions.indexOf(region)];
  const day = (value: string) =>
    new Date("2000-" + value + "T12:00:00").toLocaleDateString(locale, { month: "short", day: "numeric" });
  const localWindows = windows.filter((w) => w.region === region && w.months.includes(month));
  const visible = guides.filter((g) => g.region === region && g.months.includes(month));
  return (
    <Flex vertical gap={token.margin}>
      <SectionHeader
        icon={CalendarDays}
        color="green"
        title={t("garden.settings")}
        extra={
          manage && (
            <Button icon={<Plus />} onClick={() => edit()}>
              {t("garden.window")}
            </Button>
          )
        }
      />
      <Card>
        <Flex vertical gap={token.margin}>
          <Row gutter={[token.marginSM, token.marginSM]}>
            <Col xs={24} sm={12}>
              <Select
                style={{ width: "100%" }}
                aria-label={t("garden.region")}
                value={region}
                disabled={!manage}
                onChange={save}
                options={regions.map((value) => ({ value, label: value }))}
              />
            </Col>
            <Col xs={24} sm={12}>
              <Select
                style={{ width: "100%" }}
                aria-label={t("garden.month")}
                value={month}
                onChange={setMonth}
                options={Array.from({ length: 12 }, (_, i) => ({
                  value: i + 1,
                  label: new Date(2020, i, 1).toLocaleString(locale, { month: "long" }),
                }))}
              />
            </Col>
          </Row>
          <Callout tone="neutral">
            {t(
              basis === "reference"
                ? "garden.basisReference"
                : basis === "adapted"
                  ? "garden.basisAdapted"
                  : "garden.basisTemperate",
              { region },
            )}
          </Callout>
          {localWindows.map((w) => (
            <Card
              size="small"
              key={w.id}
              title={[w.species, w.variety].filter(Boolean).join(" · ")}
              extra={manage && <Button onClick={() => edit(w.id)}>{t("garden.edit")}</Button>}
            >
              <Flex vertical gap={token.marginXXS}>
                <Flex wrap gap={token.marginXXS}>
                  <Tag>{w.place}</Tag>
                  <Tag color="green">{t(`garden.${w.method}`)}</Tag>
                </Flex>
                <Typography.Paragraph style={{ margin: 0 }}>{w.instructions}</Typography.Paragraph>
              </Flex>
            </Card>
          ))}
          <Flex vertical gap={token.marginXS}>
            <Typography.Title level={5} style={{ margin: 0 }}>
              {t("garden.sowThisMonth", { month: monthName })}
            </Typography.Title>
            <Typography.Text type="secondary">{t("garden.sowThisMonthHint")}</Typography.Text>
            {(Object.keys(sow) as WindowKind[])
              .filter((kind) => sow[kind].length)
              .map((kind) => (
                <Flex key={kind} vertical gap={token.marginXXS}>
                  <Typography.Text strong>{t(kindLabel[kind])}</Typography.Text>
                  <Flex wrap gap={token.marginXXS}>
                    {sow[kind].map((c) => (
                      <Button key={c.id} size="small" onClick={() => setOpen(c)}>
                        {c.name[lang]}
                      </Button>
                    ))}
                  </Flex>
                </Flex>
              ))}
            {!sow.direct.length && !sow.nursery.length && !sow.transplant.length && (
              <Typography.Text type="secondary">{t("garden.nothingToSow")}</Typography.Text>
            )}
          </Flex>
          {visible.length > 0 && (
            <Typography.Title level={5} style={{ margin: 0 }}>
              {t("garden.localNotes")}
            </Typography.Title>
          )}
          {visible.map((g) => (
            <Card size="small" key={g.key}>
              <Flex vertical gap={token.marginXXS} align="start">
                <Typography.Paragraph style={{ margin: 0 }}>{t(g.key)}</Typography.Paragraph>
                <Typography.Link href={g.source} target="_blank" rel="noreferrer">
                  {t("garden.source")}
                </Typography.Link>
              </Flex>
            </Card>
          ))}
          {station && (
            <Callout tone="neutral">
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
            </Callout>
          )}
        </Flex>
      </Card>
      <Card title={t("garden.yearView")}>
        <Flex vertical gap={token.margin}>
          <Input.Search
            allowClear
            aria-label={t("garden.cropSearch")}
            placeholder={t("garden.cropSearch")}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
          {listed.length === 0 && <Typography.Text type="secondary">{t("garden.cropNone")}</Typography.Text>}
          {listed.map((c) => (
            <Flex key={c.id} vertical gap={token.marginXXS}>
              <Flex justify="space-between" align="center" gap={token.marginXS}>
                <Typography.Link onClick={() => setOpen(c)}>{c.name[lang]}</Typography.Link>
                <Tag>{t(`garden.families.${c.family}`)}</Tag>
              </Flex>
              <SeasonBar
                label={c.name[lang]}
                current={month}
                segments={seasonSegments(cropWindows(c, region).windows, t)}
              />
            </Flex>
          ))}
        </Flex>
      </Card>
      <CropSheet
        crop={open}
        region={region}
        close={() => setOpen(undefined)}
        onSow={
          onSow &&
          ((crop, continuous) => {
            setOpen(undefined);
            onSow(crop, continuous);
          })
        }
      />
    </Flex>
  );
}
