"use client";

import { Button, Card, Flex, Typography, theme } from "antd";
import dayjs from "dayjs";
import { ArrowRight, CalendarCheck, Snowflake } from "lucide-react";
import { Callout, SectionHeader } from "@/components/ui";
import { useBriefStore } from "@/features/brief/store";
import { useI18n } from "@/i18n";
import type { Locale } from "@/i18n/config";
import { cropsForMonth, findCrop, type Crop } from "../crops";
import {
  harvestDate,
  type Bed,
  type Care,
  type GardenRow,
  type Lot,
  type Preparation,
} from "../domain";

interface Item {
  key: string;
  date: string;
  text: string;
  open?: () => void;
}

/** Lo que pide atención hoy, con las fechas cargadas, la guía y el último pronóstico guardado. */
export function GardenToday({
  rows,
  region,
  openLot,
  openCalendar,
  openMaterials,
}: {
  rows: GardenRow[];
  region: string;
  openLot: (bedId: string, lotId: string) => void;
  openCalendar: () => void;
  openMaterials: () => void;
}) {
  const { t, locale } = useI18n();
  const { token } = theme.useToken();
  const lang = locale as Locale;
  const today = dayjs().format("YYYY-MM-DD");
  const soon = dayjs().add(7, "day").format("YYYY-MM-DD");
  const fmt = (date: string) =>
    new Date(date + "T12:00:00").toLocaleDateString(locale, {
      day: "numeric",
      month: "long",
    });
  const brief = useBriefStore();
  // Heladas en los próximos 3 días, del pronóstico que guardó Inicio (sin pedir nada a Internet acá).
  const frost =
    brief.weather?.city === brief.city
      ? brief.weather.days?.find(
          (d) => d.date >= today && d.date <= dayjs().add(3, "day").format("YYYY-MM-DD") && d.min <= 2,
        )
      : undefined;
  const beds = rows.filter((r): r is GardenRow<Bed> => r.kind === "bed");
  const cares = rows.filter((r): r is GardenRow<Care> => r.kind === "care");
  const items: Item[] = [];

  for (const lot of rows.filter(
    (r): r is GardenRow<Lot> => r.kind === "lot" && r.stage !== "finished",
  )) {
    const bed = beds.find((b) => b.id === lot.parent);
    if (!bed) continue;
    const crop = findCrop(lot.species);
    const name = [lot.species, lot.variety].filter(Boolean).join(" ");
    const open = () => openLot(bed.id, lot.id);
    const own = cares.filter(
      (e) => e.parent === lot.id || e.affectedLots?.includes(lot.id),
    );
    if (
      lot.propagation === "nurserySeed" &&
      !lot.transplant &&
      crop?.nurseryDays
    ) {
      const ready = harvestDate(lot.date, crop.nurseryDays);
      if (ready <= today)
        items.push({
          key: lot.id + ":t",
          date: ready,
          open,
          text: t("garden.todayTransplant", { crop: name, bed: bed.name }),
        });
    }
    const wait = own
      .filter((e) => e.action === "apply" && e.date <= today)
      .map((e) => harvestDate(e.date, e.waitDays ?? 0))
      .filter((d) => d > today)
      .sort()
      .at(-1);
    if (wait && wait <= soon)
      items.push({
        key: lot.id + ":w",
        date: wait,
        open,
        text: t("garden.todayWait", {
          crop: name,
          bed: bed.name,
          date: fmt(wait),
        }),
      });
    const expected = harvestDate(lot.date, lot.days);
    if (!wait && expected <= soon && !own.some((e) => e.action === "pick"))
      items.push({
        key: lot.id + ":h",
        date: expected,
        open,
        text: t("garden.todayHarvest", {
          crop: name,
          bed: bed.name,
          date: fmt(expected),
        }),
      });
  }
  for (const p of rows.filter(
    (r): r is GardenRow<Preparation> =>
      r.kind === "preparation" &&
      (r.status === "started" || r.status === "curing"),
  )) {
    if (p.inspectOn <= dayjs().add(3, "day").format("YYYY-MM-DD"))
      items.push({
        key: p.id,
        date: p.inspectOn,
        open: openMaterials,
        text: t("garden.todayInspect", {
          name: p.name,
          date: fmt(p.inspectOn),
        }),
      });
  }
  items.sort((a, b) => a.date.localeCompare(b.date));

  const month = dayjs().month() + 1;
  const sow = cropsForMonth(region, month);
  const toSow = [
    ...new Map(
      [...sow.direct, ...sow.nursery, ...sow.transplant].map((c) => [c.id, c]),
    ).values(),
  ] as Crop[];
  const shown = toSow.slice(0, 8).map((c) => c.name[lang]);

  return (
    <Card>
      <Flex vertical gap={token.marginSM}>
        <SectionHeader
          icon={CalendarCheck}
          color="green"
          title={t("garden.todayTitle")}
          description={t("garden.todayDescription")}
        />
        {frost && (
          <Callout tone="warning" icon={Snowflake} title={t("garden.frostTitle")}>
            {t("garden.frostText", { date: fmt(frost.date), min: Math.round(frost.min) })}
          </Callout>
        )}
        {items.length === 0 && !frost && (
          <Typography.Text type="secondary">
            {t("garden.todayEmpty")}
          </Typography.Text>
        )}
        {items.map((item) => (
          <Flex
            key={item.key}
            justify="space-between"
            align="center"
            gap={token.marginXS}
          >
            <Typography.Text>{item.text}</Typography.Text>
            {item.open && (
              <Button type="link" icon={<ArrowRight />} onClick={item.open}>
                {t("garden.openLot")}
              </Button>
            )}
          </Flex>
        ))}
        {toSow.length > 0 && (
          <Flex
            justify="space-between"
            align="center"
            gap={token.marginXS}
            wrap
          >
            <Typography.Text>
              {t("garden.todaySow", {
                month: new Date(2020, month - 1, 1).toLocaleString(locale, {
                  month: "long",
                }),
                crops:
                  shown.join(", ") +
                  (toSow.length > shown.length
                    ? ` · ${t("garden.todayMore", { n: toSow.length - shown.length })}`
                    : ""),
              })}
            </Typography.Text>
            <Button icon={<CalendarCheck />} onClick={openCalendar}>
              {t("garden.openCalendar")}
            </Button>
          </Flex>
        )}
      </Flex>
    </Card>
  );
}
