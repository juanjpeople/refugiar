"use client";

import { Button, Card, Col, Flex, Input, Modal, Row, Segmented, Tag, Typography, theme } from "antd";
import dayjs from "dayjs";
import { AnimatePresence } from "framer-motion";
import { Droplets, LayoutGrid, List, Map as MapIcon, Plus, Sprout, Utensils } from "lucide-react";
import { useState } from "react";
import { Stagger, StaggerItem } from "@/components/motion";
import { DueTag, EmptyState, FilterChips, GardenMap, IconTile, ListRow } from "@/components/ui";
import { useObjectUrl, usePhoto } from "@/features/media/hooks";
import { useI18n } from "@/i18n";
import { areaM2, coverEntry, expectedHarvest, isPerennial, overlaps, type Bed, type GardenRow, type Lot, type Routine } from "../domain";
import { nextDue } from "../schedule";
import { GardenThumb, placeMeta, plantName, useGardenUI } from "./shared";

type ViewMode = "cards" | "list";

function PlantCardCover({ photoId, alt, icon, color }: { photoId?: string; alt: string; icon: ReturnType<typeof placeMeta>["icon"]; color?: ReturnType<typeof placeMeta>["color"] }) {
  const { token } = theme.useToken();
  const full = usePhoto(photoId, "blob");
  const thumb = usePhoto(photoId, "thumb");
  const src = useObjectUrl(full ?? thumb, photoId ? photoId + ":card" : "");
  if (src) {
    return (
      <img
        src={src}
        alt={alt}
        style={{
          width: "100%",
          aspectRatio: "4 / 3",
          objectFit: "cover",
          display: "block",
          borderTopLeftRadius: token.borderRadiusLG,
          borderTopRightRadius: token.borderRadiusLG,
        }}
      />
    );
  }
  return (
    <Flex
      align="center"
      justify="center"
      style={{
        width: "100%",
        aspectRatio: "4 / 3",
        background: token.colorFillAlter,
        borderTopLeftRadius: token.borderRadiusLG,
        borderTopRightRadius: token.borderRadiusLG,
      }}
    >
      <IconTile icon={icon} color={color} size={token.controlHeightLG * 1.4} />
    </Flex>
  );
}

type Filter = "active" | "seasonal" | "perennial" | "finished" | "all";

function plain(value: string) {
  return value.normalize("NFD").replace(/\p{M}/gu, "").toLocaleLowerCase();
}

/**
 * Todo lo plantado, agrupado por lugar. Los lugares adentro de otro (macetas en un macetero)
 * van debajo, con sangría. Tocar un lugar o una planta abre su ficha.
 */
export function PlantList({ spaces = false }: { spaces?: boolean }) {
  const { t, locale } = useI18n();
  const { token } = theme.useToken();
  const ui = useGardenUI();
  const { rows } = ui;
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<Filter>("active");
  const [view, setView] = useState<ViewMode>("cards");
  const [map, setMap] = useState(false);
  const today = dayjs().format("YYYY-MM-DD");
  const places = rows.filter((r): r is GardenRow<Bed> => r.kind === "bed");
  const lots = rows
    .filter((r): r is GardenRow<Lot> => r.kind === "lot")
    .sort((a, b) => b.date.localeCompare(a.date) || b.createdAt - a.createdAt);
  const routines = rows.filter((r): r is GardenRow<Routine> => r.kind === "routine");
  const q = plain(query.trim());
  const fmt = (date: string) => new Date(date + "T12:00:00").toLocaleDateString(locale, { day: "numeric", month: "short" });

  const keep = (lot: Lot) =>
    filter === "all" ||
    (filter === "finished" ? lot.stage === "finished" : lot.stage !== "finished") &&
      (filter !== "seasonal" || !isPerennial(lot)) &&
      (filter !== "perennial" || isPerennial(lot));
  const placeMatches = (place: Bed) => !q || plain(place.name).includes(q);
  const lotMatches = (lot: Lot) => !q || plain([lot.species, lot.variety, lot.notes].filter(Boolean).join(" ")).includes(q);
  const visibleLots = (place: GardenRow<Bed>) =>
    lots.filter((l) => l.parent === place.id && keep(l) && (placeMatches(place) || lotMatches(l)));
  const children = (id: string) => places.filter((p) => p.within === id);
  // Un lugar aparece si tiene plantas que mostrar o algo adentro que aparece. Vacío, aparece
  // cuando coincide con la búsqueda y el filtro no pide un tipo de planta.
  const shows = (place: GardenRow<Bed>, depth = 0): boolean =>
    depth < 10 &&
    (visibleLots(place).length > 0 ||
      children(place.id).some((c) => shows(c, depth + 1)) ||
      (placeMatches(place) && (filter === "active" || filter === "all")));
  const roots = places.filter((p) => !p.within || !places.some((o) => o.id === p.within));
  const nextTask = (id: string) =>
    routines
      .filter((r) => r.parent === id)
      .map((r) => nextDue(r, rows, today))
      .sort((a, b) => a.inDays - b.inDays)[0];

  const lotRow = (lot: GardenRow<Lot>, depth: number, index: number) => {
    const expected = expectedHarvest(lot);
    const left = expected ? dayjs(expected).diff(dayjs(today), "day") : undefined;
    const task = nextTask(lot.id);
    const photo = coverEntry(rows, lot.id);
    return (
      <div key={lot.id} style={{ paddingInlineStart: Math.min(depth, 3) * token.paddingSM }}>
        <ListRow
          index={index}
          leading={
            <GardenThumb
              photoId={photo?.photoId}
              alt={plantName(lot)}
              icon={Sprout}
              color={lot.stage === "finished" ? undefined : "green"}
              size={token.controlHeight + token.marginXXS}
            />
          }
          title={[plantName(lot), lot.plantCount ? t("garden.plantsCountLabel", { n: lot.plantCount }) : ""].filter(Boolean).join(" · ")}
          onOpen={() => ui.openDetail(lot.id)}
          meta={
            <>
              <Tag color={lot.stage === "finished" ? "default" : lot.stage === "harvest" ? "success" : "blue"} style={{ marginInlineEnd: 0 }}>
                {isPerennial(lot) && lot.stage !== "finished" ? t("garden.lifecycle.perennial") : t(`garden.${lot.stage}`)}
              </Tag>
              {task && <DueTag inDays={task.inDays} />}
              {lot.stage !== "finished" && left !== undefined && (
                <span>{left > 0 ? t("garden.daysLeft", { n: left }) : t("garden.readyToHarvest")}</span>
              )}
              <span>{t("garden.startedOn", { date: fmt(lot.date) })}</span>
            </>
          }
        />
      </div>
    );
  };

  const placeBlock = (place: GardenRow<Bed>, depth: number): React.ReactNode[] => {
    if (!shows(place)) return [];
    const meta = placeMeta(place.areaType);
    const own = visibleLots(place);
    const task = nextTask(place.id);
    const m2 = areaM2(place);
    const photo = coverEntry(rows, place.id);
    return [
      <div key={place.id} style={{ paddingInlineStart: Math.min(depth, 3) * token.paddingSM }}>
        <ListRow
          leading={
            <GardenThumb
              photoId={photo?.photoId}
              alt={place.name}
              icon={meta.icon}
              color={meta.color}
              size={token.controlHeightLG + token.marginXS}
            />
          }
          title={place.name}
          onOpen={() => ui.openDetail(place.id)}
          meta={
            <>
              <span>{t(meta.label)}</span>
              {m2 > 0 && <span>{t("garden.surfaceM2", { m2: m2.toLocaleString(locale, { maximumFractionDigits: 1 }) })}</span>}
              {place.sun > 0 && <span>{t("garden.sunHours", { n: place.sun })}</span>}
              {task && <DueTag inDays={task.inDays} />}
              {own.length === 0 && children(place.id).length === 0 && <span>{t("garden.placeEmptyRow")}</span>}
            </>
          }
          trailing={
            (ui.manage || ui.helper) && (
              <Flex gap={token.marginXXS}>
                <Button
                  type="text"
                  icon={<Droplets aria-hidden />}
                  aria-label={t("garden.quickWater")}
                  onClick={() => ui.water(place.id)}
                />
                {ui.manage && (
                  <Button
                    type="text"
                    icon={<Plus aria-hidden />}
                    aria-label={t("garden.addHere")}
                    onClick={() => ui.addPlant({ placeId: place.id })}
                  />
                )}
              </Flex>
            )
          }
        />
      </div>,
      ...own.map((lot, i) => lotRow(lot, depth + 1, i)),
      ...children(place.id).flatMap((child) => placeBlock(child, depth + 1)),
    ];
  };

  const showTree = view === "list" || (spaces && !!q);
  const blocks = !showTree ? [] : roots.map((root) => ({ root, nodes: placeBlock(root, 0) })).filter((b) => b.nodes.length > 0);
  const measured = places.filter((p) => !p.within && p.width > 0 && p.length > 0);
  // Los lugares nuevos no tienen posición: si alguno se pisa, el plano los pone en fila.
  const clash = measured.some((a, i) => measured.slice(i + 1).some((b) => overlaps(a, b)));
  const plotted = clash
    ? measured.reduce<{ x: number; plots: GardenRow<Bed>[] }>(
        (acc, p) => ({ x: acc.x + p.width + 30, plots: [...acc.plots, { ...p, x: acc.x, y: 0 }] }),
        { x: 0, plots: [] },
      ).plots
    : measured;

  const visibleAllLots = lots.filter((l) => {
    if (!keep(l)) return false;
    const place = places.find((p) => p.id === l.parent);
    return (place && placeMatches(place)) || lotMatches(l);
  });

  return (
    <Flex vertical gap={token.margin}>
      <Flex gap={token.marginXS} wrap align="center">
        <Input.Search
          allowClear
          style={{ flex: "1 1 220px" }}
          aria-label={t(spaces ? "garden.spaceSearch" : "garden.plantsSearch")}
          placeholder={t(spaces ? "garden.spaceSearch" : "garden.plantsSearch")}
          value={query}
          onChange={(e) => setQuery(e.target.value)}
        />
        <Segmented
          value={view}
          onChange={(v) => setView(v as ViewMode)}
          options={[
            { value: "cards", icon: <LayoutGrid aria-hidden />, label: t("garden.viewCards") },
            { value: "list", icon: <List aria-hidden />, label: t("garden.viewList") },
          ]}
        />
        {spaces && measured.length > 0 && (
          <Button icon={<MapIcon />} onClick={() => setMap(true)}>
            {t("garden.mapView")}
          </Button>
        )}
      </Flex>
      {!spaces && <FilterChips
        label={t("garden.tabPlants")}
        value={filter}
        onChange={setFilter}
        options={(["active", "seasonal", "perennial", "finished", "all"] as const).map((value) => ({
          value,
          label: t(`garden.plantsFilter.${value}`),
        }))}
      />}
      {spaces && ui.manage && places.length > 0 && (
        <Button icon={<Plus />} onClick={() => ui.addPlace()}>{t("garden.addSpace")}</Button>
      )}
      {places.length === 0 || (!spaces && !lots.length) ? (
        <Card>
          <EmptyState
            icon={Sprout}
            title={t("garden.plantsEmpty")}
            description={t("garden.plantsEmptyHint")}
            action={
              ui.manage && (
                <Flex gap={token.marginXS} wrap justify="center">
                  <Button type="primary" icon={<Sprout />} onClick={() => ui.addPlant({ grown: true })}>
                    {t("garden.alreadyPlant")}
                  </Button>
                  <Button onClick={() => ui.addPlant()}>{t("garden.newSow")}</Button>
                  <Button icon={<Plus />} onClick={() => ui.addPlace()}>
                    {t("garden.addPlace")}
                  </Button>
                </Flex>
              )
            }
          />
        </Card>
      ) : spaces && !showTree ? (
        <Stagger>
          <Row gutter={[token.marginSM, token.marginSM]}>
            {roots.map((place) => {
              const meta = placeMeta(place.areaType);
              const inner = children(place.id);
              const own = visibleLots(place);
              const task = nextTask(place.id);
              const inside = [...inner.map((p) => p.name), ...own.map(plantName)];
              return (
                <Col key={place.id} xs={24} sm={12} lg={8}>
                  <StaggerItem>
                    <Card styles={{ body: { padding: 0 } }}>
                      <ListRow
                        leading={<GardenThumb photoId={coverEntry(rows, place.id)?.photoId} alt={place.name}
                          icon={meta.icon} color={meta.color} size={token.controlHeightLG * 2} />}
                        title={place.name}
                        onOpen={() => ui.openDetail(place.id)}
                        meta={<>
                          <span>{inside.join(" · ") || t("garden.placeEmptyRow")}</span>
                          {task && <DueTag inDays={task.inDays} />}
                        </>}
                        divider={false}
                      />
                      {(ui.manage || ui.helper) && (
                        <Flex gap={token.marginXS} wrap style={{ padding: token.paddingSM, paddingTop: 0 }}>
                          <Button icon={<Droplets />} onClick={() => ui.water(place.id)}>{t("garden.quickWater")}</Button>
                          <Button icon={<Plus />} onClick={() => ui.activity([place.id])}>{t("garden.logActivity")}</Button>
                        </Flex>
                      )}
                    </Card>
                  </StaggerItem>
                </Col>
              );
            })}
          </Row>
        </Stagger>
      ) : (!showTree ? !visibleAllLots.length : !blocks.length) ? (
        <Card>
          <EmptyState icon={Sprout} title={t("garden.plantsNoMatch")} />
        </Card>
      ) : !showTree ? (
        <Stagger>
          <Row gutter={[token.marginSM, token.marginSM]}>
            {visibleAllLots.map((lot) => {
              const place = places.find((p) => p.id === lot.parent);
              const meta = placeMeta(place?.areaType);
              const photo = coverEntry(rows, lot.id);
              const expected = expectedHarvest(lot);
              const left = expected ? dayjs(expected).diff(dayjs(today), "day") : undefined;
              const task = nextTask(lot.id) ?? (place ? nextTask(place.id) : undefined);
              const finished = lot.stage === "finished";
              const canHarvest = ui.manage && !finished && lot.stage === "harvest";
              return (
                <Col key={lot.id} xs={12} sm={8} md={6}>
                  <StaggerItem style={{ height: "100%" }}>
                    <Card
                      hoverable
                      onClick={() => ui.openDetail(lot.id)}
                      onKeyDown={(e) => {
                        if (e.currentTarget === e.target && (e.key === "Enter" || e.key === " ")) {
                          e.preventDefault();
                          ui.openDetail(lot.id);
                        }
                      }}
                      tabIndex={0}
                      aria-label={plantName(lot)}
                      cover={<PlantCardCover photoId={photo?.photoId} alt={plantName(lot)} icon={Sprout} color={finished ? undefined : meta.color} />}
                      styles={{ body: { padding: token.paddingSM } }}
                      style={{ height: "100%", display: "flex", flexDirection: "column" }}
                    >
                      <Flex vertical gap={token.marginXXS} style={{ flex: 1 }}>
                        <Typography.Text strong ellipsis>
                          {plantName(lot)}
                        </Typography.Text>
                        {place && (
                          <Typography.Text type="secondary" ellipsis style={{ fontSize: token.fontSizeSM }}>
                            {place.name}
                          </Typography.Text>
                        )}
                        <Flex wrap gap={token.marginXXS} style={{ marginTop: token.marginXXS }}>
                          <Tag color={finished ? "default" : lot.stage === "harvest" ? "success" : "blue"} style={{ marginInlineEnd: 0 }}>
                            {isPerennial(lot) && !finished ? t("garden.lifecycle.perennial") : t(`garden.${lot.stage}`)}
                          </Tag>
                          {task && <DueTag inDays={task.inDays} />}
                        </Flex>
                        {!finished && left !== undefined && (
                          <Typography.Text type="secondary" style={{ fontSize: token.fontSizeSM }}>
                            {left > 0 ? t("garden.daysLeft", { n: left }) : t("garden.readyToHarvest")}
                          </Typography.Text>
                        )}
                        {(ui.manage || ui.helper) && !finished && (
                          <Flex gap={token.marginXXS} style={{ marginTop: token.marginXS }}>
                            <Button
                              size="small"
                              icon={<Droplets aria-hidden />}
                              aria-label={t("garden.quickWater")}
                              onClick={(e) => {
                                e.stopPropagation();
                                ui.water(lot.id);
                              }}
                            />
                            {canHarvest && (
                              <Button
                                size="small"
                                type="primary"
                                icon={<Utensils aria-hidden />}
                                onClick={(e) => {
                                  e.stopPropagation();
                                  ui.record("pick", lot.id);
                                }}
                              >
                                {t("garden.pickAction")}
                              </Button>
                            )}
                          </Flex>
                        )}
                      </Flex>
                    </Card>
                  </StaggerItem>
                </Col>
              );
            })}
          </Row>
        </Stagger>
      ) : (
        <Stagger style={{ display: "flex", flexDirection: "column", gap: token.marginSM }}>
          {blocks.map(({ root, nodes }) => (
            <StaggerItem key={root.id}>
              <Card styles={{ body: { padding: 0 } }}>
                <AnimatePresence initial={false}>{nodes}</AnimatePresence>
              </Card>
            </StaggerItem>
          ))}
        </Stagger>
      )}
      <Modal open={map} title={t("garden.mapTitle")} footer={null} onCancel={() => setMap(false)}>
        <GardenMap
          label={t("garden.mapTitle")}
          plots={plotted.map((p) => ({
            ...p,
            subtitle: t("garden.surfaceM2", { m2: areaM2(p).toLocaleString(locale, { maximumFractionDigits: 1 }) }),
          }))}
          selected=""
          onSelect={(id) => {
            setMap(false);
            ui.openDetail(id);
          }}
        />
        <Typography.Paragraph type="secondary" style={{ marginTop: token.marginSM, marginBottom: 0 }}>
          {t("garden.mapHint")}
        </Typography.Paragraph>
      </Modal>
    </Flex>
  );
}
