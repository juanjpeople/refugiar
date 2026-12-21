"use client";

import { Button, Card, Col, Flex, Row, Typography, theme } from "antd";
import dayjs from "dayjs";
import { useLiveQuery } from "dexie-react-hooks";
import { ArrowRight, Droplets, CalendarCheck, CalendarDays, CloudRain, ListChecks, Plus, Snowflake, Sprout, Utensils } from "lucide-react";
import { Stagger, StaggerItem } from "@/components/motion";
import { Callout, SectionHeader, StatTile } from "@/components/ui";
import { useBriefStore } from "@/features/brief/store";
import { getStockStatus } from "@/features/inventory/domain";
import { formatQuantity } from "@/features/inventory/format";
import { useI18n } from "@/i18n";
import type { Locale } from "@/i18n/config";
import { db } from "@/lib/db";
import { cropsForMonth, findCrop, type Crop } from "../crops";
import { expectedHarvest, harvestDate, type Bed, type Care, type GardenRow, type Lot, type Preparation, type Product, type Routine } from "../domain";
import { nextDue } from "../schedule";
import { RoutineRows } from "./RoutineRows";
import { plantName, useGardenUI } from "./shared";

interface Item {
  key: string;
  date: string;
  text: string;
  open?: () => void;
  harvestLotId?: string;
}

/**
 * La portada de Huerta: lo que toca hacer (rutinas atrasadas y de hoy, y lo de la semana), los
 * avisos que salen de las fechas y la guía, lo que se está terminando y qué sembrar este mes.
 */
export function GardenToday({
  openCalendar,
  openSupplies,
  today = dayjs().format("YYYY-MM-DD"),
}: {
  openCalendar: () => void;
  openSupplies: () => void;
  today?: string;
}) {
  const { t, locale, format } = useI18n();
  const { token } = theme.useToken();
  const ui = useGardenUI();
  const { rows, region } = ui;
  const lang = locale as Locale;
  const soon = dayjs(today).add(7, "day").format("YYYY-MM-DD");
  const fmt = (date: string) =>
    new Date(date + "T12:00:00").toLocaleDateString(locale, { day: "numeric", month: "long" });
  const brief = useBriefStore();
  // Heladas en los próximos 3 días y lluvia hoy/mañana, del pronóstico que guardó Inicio (sin pedir nada a Internet acá).
  const tomorrow = dayjs(today).add(1, "day").format("YYYY-MM-DD");
  const frost =
    brief.weather?.city === brief.city
      ? brief.weather.days?.find(
          (d) => d.date >= today && d.date <= dayjs(today).add(3, "day").format("YYYY-MM-DD") && d.min <= 2,
        )
      : undefined;
  const rain =
    brief.weather?.city === brief.city
      ? brief.weather.days?.find((d) => (d.date === today || d.date === tomorrow) && d.rain >= 5)
      : undefined;
  const beds = rows.filter((r): r is GardenRow<Bed> => r.kind === "bed");
  const cares = rows.filter((r): r is GardenRow<Care> => r.kind === "care");
  const products = rows.filter((r): r is GardenRow<Product> => r.kind === "product");
  const stockIds = products.flatMap((p) => (p.inventoryId ? [p.inventoryId] : []));
  const stock = useLiveQuery(() => db.inventory.bulkGet(stockIds), [stockIds.join("|")]);

  const routines = rows.filter((r): r is GardenRow<Routine> => r.kind === "routine");
  const withDue = routines.map((routine) => ({ routine, due: nextDue(routine, rows, today) }));
  const due = withDue.filter((r) => r.due.inDays <= 0).map((r) => r.routine);
  const next = withDue.filter((r) => r.due.inDays > 0 && r.due.inDays <= 7).map((r) => r.routine);

  const items: Item[] = [];
  for (const lot of rows.filter((r): r is GardenRow<Lot> => r.kind === "lot" && r.stage !== "finished")) {
    const bed = beds.find((b) => b.id === lot.parent);
    if (!bed) continue;
    const crop = findCrop(lot.species);
    const name = plantName(lot);
    const open = () => ui.openDetail(lot.id);
    const own = cares.filter((e) => e.parent === lot.id || e.affectedLots?.includes(lot.id));
    if (lot.propagation === "nurserySeed" && !lot.transplant && crop?.nurseryDays) {
      const ready = harvestDate(lot.date, crop.nurseryDays);
      if (ready <= today)
        items.push({ key: lot.id + ":t", date: ready, open, text: t("garden.todayTransplant", { crop: name, bed: bed.name }) });
    }
    const wait = own
      .filter((e) => e.action === "apply" && e.date <= today)
      .map((e) => harvestDate(e.date, e.waitDays ?? 0))
      .filter((d) => d > today)
      .sort()
      .at(-1);
    if (wait && wait <= soon)
      items.push({ key: lot.id + ":w", date: wait, open, text: t("garden.todayWait", { crop: name, bed: bed.name, date: fmt(wait) }) });
    const expected = expectedHarvest(lot);
    if (!wait && expected && expected <= soon && !own.some((e) => e.action === "pick"))
      items.push({
        key: lot.id + ":h",
        date: expected,
        open,
        harvestLotId: lot.id,
        text: t("garden.todayHarvest", { crop: name, bed: bed.name, date: fmt(expected) }),
      });
  }
  for (const p of rows.filter(
    (r): r is GardenRow<Preparation> => r.kind === "preparation" && (r.status === "started" || r.status === "curing"),
  )) {
    if (p.inspectOn <= dayjs(today).add(3, "day").format("YYYY-MM-DD"))
      items.push({ key: p.id, date: p.inspectOn, open: openSupplies, text: t("garden.todayInspect", { name: p.name, date: fmt(p.inspectOn) }) });
  }
  for (const product of products) {
    const item = stock?.find((i) => i?.id === product.inventoryId);
    if (!item || getStockStatus(item) === "ok") continue;
    items.push({
      key: product.id + ":s",
      date: today,
      open: openSupplies,
      text: t("garden.lowStock", { name: product.name, amount: formatQuantity(t, item.quantity, item.unit, format.number) }),
    });
  }
  items.sort((a, b) => a.date.localeCompare(b.date));

  const month = dayjs(today).month() + 1;
  const sow = cropsForMonth(region, month);
  const toSow = [...new Map([...sow.direct, ...sow.nursery, ...sow.transplant].map((c) => [c.id, c])).values()] as Crop[];
  const monthName = new Date(2020, month - 1, 1).toLocaleString(locale, { month: "long" });
  const watering = [...new Set(due.filter((r) => r.task === "water").map((r) => r.parent))];

  return (
    <Stagger style={{ display: "flex", flexDirection: "column", gap: token.margin }}>
      <StaggerItem>
        <Card>
          <SectionHeader icon={ListChecks} color="green" title={t("garden.todoTitle")} description={t("garden.todoDescription")} />
          {watering.length > 1 && (ui.manage || ui.helper) && (
            <Button icon={<Droplets />} style={{ marginBottom: token.marginSM }} onClick={() => ui.activity(watering, "water")}>
              {t("garden.waterGroup", { n: watering.length })}
            </Button>
          )}
          {due.length > 0 ? (
            <RoutineRows routines={due} showTarget today={today} />
          ) : (
            <Flex vertical gap={token.marginXS} align="start">
              <Typography.Text strong>{t("garden.todoEmpty")}</Typography.Text>
              <Typography.Text type="secondary">{t("garden.todoEmptyHint")}</Typography.Text>
              {ui.manage && routines.length === 0 && (
                <Button icon={<Plus />} onClick={() => ui.activity()}>
                  {t(beds.length ? "garden.logActivity" : "garden.add")}
                </Button>
              )}
            </Flex>
          )}
          {next.length > 0 && (
            <Flex vertical gap={token.marginXS} style={{ marginTop: token.margin }}>
              <Typography.Text strong type="secondary">
                {t("garden.todoNext")}
              </Typography.Text>
              <RoutineRows routines={next} showTarget today={today} />
            </Flex>
          )}
        </Card>
      </StaggerItem>

      {frost && (
        <StaggerItem>
          <Callout tone="warning" icon={Snowflake} title={t("garden.frostTitle")}>
            {t("garden.frostText", { date: fmt(frost.date), min: Math.round(frost.min) })}
          </Callout>
        </StaggerItem>
      )}

      {rain && (
        <StaggerItem>
          <Callout tone="neutral" icon={CloudRain} title={t("garden.rainTitle")}>
            {t("garden.rainText", { date: fmt(rain.date), mm: Math.round(rain.rain) })}
          </Callout>
        </StaggerItem>
      )}

      {items.length > 0 && (
        <StaggerItem>
          <Card>
            <SectionHeader icon={CalendarCheck} color="gold" title={t("garden.todayTitle")} description={t("garden.todayDescription")} />
            <Flex vertical gap={token.marginXS}>
              {items.map((item) => (
                <Flex key={item.key} justify="space-between" align="center" gap={token.marginXS} wrap>
                  <Typography.Text>{item.text}</Typography.Text>
                  <Flex gap={token.marginXXS} align="center">
                    {ui.manage && item.harvestLotId && (
                      <Button size="small" icon={<Utensils aria-hidden />} onClick={() => ui.record("pick", item.harvestLotId!)}>
                        {t("garden.pickAction")}
                      </Button>
                    )}
                    {item.open && (
                      <Button type="link" icon={<ArrowRight aria-hidden />} onClick={item.open}>
                        {t("garden.openLot")}
                      </Button>
                    )}
                  </Flex>
                </Flex>
              ))}
            </Flex>
          </Card>
        </StaggerItem>
      )}

      <StaggerItem>
        <Card>
          <SectionHeader
            icon={Sprout}
            color="green"
            title={t("garden.sowThisMonth", { month: monthName })}
            description={t("garden.sowTodayHint")}
            extra={
              <Button icon={<CalendarDays />} onClick={openCalendar}>
                {t("garden.openCalendar")}
              </Button>
            }
          />
          {toSow.length > 0 ? (
            <Flex wrap gap={token.marginXS}>
              {toSow.map((c) => (
                <Button key={c.id} onClick={() => ui.openCrop(c)}>
                  {c.name[lang]}
                </Button>
              ))}
            </Flex>
          ) : (
            <Typography.Text type="secondary">{t("garden.nothingToSow")}</Typography.Text>
          )}
        </Card>
      </StaggerItem>
    </Stagger>
  );
}

export function GardenSummary() {
  const { t, locale } = useI18n();
  const { token } = theme.useToken();
  const { rows } = useGardenUI();
  const beds = rows.filter((r) => r.kind === "bed");
  const cares = rows.filter((r) => r.kind === "care");
  const due = rows.filter((r) => r.kind === "routine" && nextDue(r, rows).inDays <= 0);
  const activeLots = rows.filter((r): r is GardenRow<Lot> => r.kind === "lot" && r.stage !== "finished");
  const totalGrams = cares.filter((c) => c.action === "pick").reduce((sum, c) => sum + (c.grams ?? 0), 0);
  const harvestedKg = totalGrams >= 1000;
  const harvestedValue = harvestedKg ? Number((totalGrams / 1000).toFixed(1)) : totalGrams;

  return (
    <Row gutter={[token.marginSM, token.marginSM]}>
      <Col xs={12} sm={6}>
        <StatTile label={t("garden.statDue")} value={due.length} tone={due.length > 0 ? "warning" : "success"} />
      </Col>
      <Col xs={12} sm={6}>
        <StatTile label={t("garden.statActive")} value={activeLots.length} tone="success" />
      </Col>
      <Col xs={12} sm={6}>
        <StatTile label={t("garden.statPlaces")} value={beds.length} tone="neutral" />
      </Col>
      <Col xs={12} sm={6}>
        <StatTile
          label={t("garden.statHarvested")}
          value={harvestedValue}
          suffix={harvestedKg ? "kg" : "g"}
          format={(n) => n.toLocaleString(locale, { maximumFractionDigits: harvestedKg ? 1 : 0 })}
          tone="primary"
        />
      </Col>
    </Row>
  );
}
