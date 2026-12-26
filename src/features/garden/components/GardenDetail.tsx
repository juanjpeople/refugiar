"use client";

import { Button, Card, Collapse, Divider, Drawer, Dropdown, Flex, Grid, Image, Popconfirm, Progress, Tag, Typography, theme } from "antd";
import dayjs from "dayjs";
import {
  ArrowRightLeft,
  Camera,
  Droplets,
  FlaskConical,
  Pencil,
  Plus,
  Repeat,
  Scissors,
  Sprout,
  Trash2,
  Utensils,
  X,
} from "lucide-react";
import { useState, type ReactNode } from "react";
import { useLiveQuery } from "dexie-react-hooks";
import Link from "next/link";
import { Reveal } from "@/components/motion";
import { Callout, DueTag, ListRow, PhotoCover } from "@/components/ui";
import { useEnsurePhoto, useObjectUrl, usePhoto, usePhotos } from "@/features/media/hooks";
import { useI18n } from "@/i18n";
import { useCurrentUser } from "@/lib/auth/session";
import { db } from "@/lib/db";
import { findCrop } from "../crops";
import {
  actionsFor,
  ancestors,
  areaM2,
  coverEntry,
  expectedHarvest,
  harvestDate,
  isMovable,
  isPerennial,
  type Bed,
  type Care,
  type GardenRow,
  type Lot,
  type Routine,
  type Stage,
} from "../domain";
import { pairing, relevantLotHistory } from "../reference";
import { nextDue, placeSuggestions, plantSuggestions, type Suggestion } from "../schedule";
import { removePlace, removePlant, setCover } from "../service";
import { CropFacts } from "./CropCard";
import { Journal } from "./Journal";
import type { Editor } from "./RecordForm";
import { RoutineRows, useRoutineTitle } from "./RoutineRows";
import { GardenThumb, placeMeta, plantName, TASK_META, useGardenUI } from "./shared";

function Section({ title, extra, children }: { title: ReactNode; extra?: ReactNode; children: ReactNode }) {
  const { token } = theme.useToken();
  return (
    <Flex vertical gap={token.marginSM}>
      <Flex justify="space-between" align="center" gap={token.marginXS} wrap>
        <Typography.Title level={5} style={{ margin: 0 }}>
          {title}
        </Typography.Title>
        {extra}
      </Flex>
      {children}
    </Flex>
  );
}

function plainText(value: string) {
  return value.normalize("NFD").replace(/\p{M}/gu, "").toLocaleLowerCase();
}

/** Tira cronológica de fotos (de la más vieja a la más nueva) para ver cómo creció. */
function PhotoTimeline({ entries }: { entries: GardenRow<Care>[] }) {
  const { t, locale } = useI18n();
  const { token } = theme.useToken();
  const photos = entries
    .filter((e) => e.photoId)
    .sort((a, b) => a.date.localeCompare(b.date) || a.createdAt - b.createdAt);
  if (photos.length < 2) return null;
  const fmt = (date: string) =>
    new Date(date + "T12:00:00").toLocaleDateString(locale, { day: "numeric", month: "short" });
  return (
    <Section title={t("garden.photosTimeline")}>
      <Flex gap={token.marginXS} style={{ overflowX: "auto", paddingBottom: token.paddingXXS }}>
        {photos.map((entry) => (
          <TimelinePhoto key={entry.id} photoId={entry.photoId!} date={fmt(entry.date)} note={entry.note} />
        ))}
      </Flex>
    </Section>
  );
}

function TimelinePhoto({ photoId, date, note }: { photoId: string; date: string; note?: string }) {
  const { token } = theme.useToken();
  const thumb = usePhoto(photoId, "thumb");
  const full = usePhoto(photoId, "blob");
  const thumbUrl = useObjectUrl(thumb, photoId + ":thumb");
  const fullUrl = useObjectUrl(full ?? thumb, photoId + ":full");
  if (!thumbUrl) return null;
  return (
    <Flex vertical gap={token.marginXXS} style={{ flexShrink: 0, width: 108 }}>
      <Image
        src={thumbUrl}
        alt={note || date}
        width={108}
        height={81}
        preview={{ src: fullUrl ?? thumbUrl }}
        style={{
          width: 108,
          height: 81,
          objectFit: "cover",
          borderRadius: token.borderRadiusLG,
          border: `${token.lineWidth}px solid ${token.colorBorderSecondary}`,
          display: "block",
        }}
      />
      <Typography.Text type="secondary" ellipsis style={{ fontSize: token.fontSizeSM }}>
        {date}
      </Typography.Text>
    </Flex>
  );
}

/** Recetas de la casa que nombran la especie entre sus ingredientes. */
function RelatedRecipes({ species }: { species: string }) {
  const { t } = useI18n();
  const { token } = theme.useToken();
  const needle = plainText(species.trim().split(/\s+/)[0] ?? "");
  const matches = useLiveQuery(async () => {
    if (needle.length < 3) return [];
    const all = await db.recipes.toArray();
    return all
      .filter((r) => r.ingredients.some((i) => plainText(i.name).includes(needle)))
      .slice(0, 6);
  }, [needle]);
  if (!matches?.length) return null;
  return (
    <Section title={t("garden.inRecipes")}>
      <Flex wrap gap={token.marginXS}>
        {matches.map((recipe) => (
          <Link key={recipe.id} href={`/recetas/ver?id=${encodeURIComponent(recipe.id)}`}>
            <Tag color="green" style={{ cursor: "pointer", marginInlineEnd: 0 }}>
              {recipe.name}
            </Tag>
          </Link>
        ))}
      </Flex>
    </Section>
  );
}

/** Rutinas de un lugar o una planta, con las sugeridas que todavía no están. */
function Routines({ parent, routines, suggestions }: { parent: string; routines: GardenRow<Routine>[]; suggestions: (Suggestion & { parent: string })[] }) {
  const { t } = useI18n();
  const { token } = theme.useToken();
  const ui = useGardenUI();
  const title = useRoutineTitle();
  const missing = suggestions.filter((s) => !routines.some((r) => r.task === s.task && (s.task !== "sow" || r.species === s.species)));
  // Sin rutinas ni sugerencias, no hay sección: solo el botón para la primera.
  if (routines.length === 0 && (!ui.manage || missing.length === 0))
    return ui.manage ? (
      <Flex>
        <Button icon={<Plus />} onClick={() => ui.addRoutine(parent)}>
          {t("garden.addRoutine")}
        </Button>
      </Flex>
    ) : null;
  return (
    <Section
      title={t("garden.routinesTitle")}
      extra={
        ui.manage && (
          <Button icon={<Plus />} onClick={() => ui.addRoutine(parent)}>
            {t("garden.addRoutine")}
          </Button>
        )
      }
    >
      {routines.length > 0 && <RoutineRows routines={routines} />}
      {ui.manage && missing.length > 0 && (
        <Flex vertical gap={token.marginXS}>
          <Typography.Text type="secondary">{t("garden.suggestedHint")}</Typography.Text>
          <Flex wrap gap={token.marginXS}>
            {missing.map((s) => {
              const Icon = TASK_META[s.task].icon;
              return (
                <Button
                  key={s.task + (s.species ?? "")}
                  icon={s.task === "sow" ? <Repeat /> : <Icon />}
                  onClick={() => ui.addRoutine(s.parent, { task: s.task, every: s.every, months: s.months, species: s.species })}
                >
                  {`${title({ kind: "routine", parent: s.parent, task: s.task, every: s.every, species: s.species })} · ${t("garden.every", { count: s.every })}`}
                </Button>
              );
            })}
          </Flex>
        </Flex>
      )}
    </Section>
  );
}

function MoreActions({ parent, items }: { parent: string; items: Editor[] }) {
  const { t } = useI18n();
  const ui = useGardenUI();
  return (
    <Dropdown
      trigger={["click"]}
      menu={{
        items: items.map((key) => ({ key, label: t(`garden.${key}` as "garden.note") })),
        onClick: ({ key }) => ui.record(key as Editor, parent),
      }}
    >
      <Button>{t("garden.moreActions")}</Button>
    </Dropdown>
  );
}

function PlaceBody({ place, cover }: { place: GardenRow<Bed>; cover?: string }) {
  const { t, locale } = useI18n();
  const { token } = theme.useToken();
  const ui = useGardenUI();
  const actor = useCurrentUser();
  const { rows } = ui;
  const lawn = place.areaType === "lawn";
  const lots = rows.filter((r): r is GardenRow<Lot> => r.kind === "lot" && r.parent === place.id);
  const active = lots.filter((l) => l.stage !== "finished");
  const finished = lots.filter((l) => l.stage === "finished");
  const inner = rows.filter((r): r is GardenRow<Bed> => r.kind === "bed" && r.within === place.id);
  const routines = rows.filter((r): r is GardenRow<Routine> => r.kind === "routine" && r.parent === place.id);
  const cares = rows
    .filter((r): r is GardenRow<Care> => r.kind === "care" && r.parent === place.id)
    .sort((a, b) => b.date.localeCompare(a.date) || b.createdAt - a.createdAt);
  const m2 = areaM2(place);
  const today = dayjs().format("YYYY-MM-DD");
  const can = actionsFor(rows, place.id);
  const more = can.filter((a) => a !== "water" && a !== "photo" && a !== "apply" && a !== "mow");
  const lotRow = (lot: GardenRow<Lot>, index: number, last: boolean) => {
    const expected = expectedHarvest(lot);
    return (
      <ListRow
        key={lot.id}
        index={index}
        divider={!last}
        leading={
          <GardenThumb
            photoId={coverEntry(rows, lot.id)?.photoId}
            alt={plantName(lot)}
            icon={Sprout}
            color={lot.stage === "finished" ? undefined : "green"}
            size={token.controlHeight + token.marginXXS}
          />
        }
        title={[plantName(lot), lot.plantCount ? t("garden.plantsCountLabel", { n: lot.plantCount }) : ""].filter(Boolean).join(" · ")}
        meta={
          <>
            <span>{isPerennial(lot) && lot.stage !== "finished" ? t("garden.lifecycle.perennial") : t(`garden.${lot.stage}`)}</span>
            {expected && lot.stage !== "finished" && (
              <span>{t("garden.expected", { date: new Date(expected + "T12:00:00").toLocaleDateString(locale) })}</span>
            )}
          </>
        }
        onOpen={() => ui.openDetail(lot.id)}
      />
    );
  };

  return (
    <Flex vertical gap={token.marginLG}>
      {(ui.manage || ui.helper) && (
        <Flex wrap gap={token.marginXS}>
          <Button type="primary" icon={<Droplets />} onClick={() => ui.water(place.id)}>
            {t("garden.quickWater")}
          </Button>
          {lawn && ui.manage && (
            <Button icon={<Scissors />} onClick={() => ui.record("mow", place.id)}>
              {t("garden.mow")}
            </Button>
          )}
          {ui.manage && can.includes("apply") && (
            <Button icon={<FlaskConical />} onClick={() => ui.record("apply", place.id)}>
              {t("garden.applyAction")}
            </Button>
          )}
          <Button icon={<Camera />} onClick={() => ui.record("photo", place.id)}>
            {t("garden.photo")}
          </Button>
          {ui.manage && isMovable(place) && (
            <Button icon={<ArrowRightLeft />} onClick={() => ui.movePlace(place.id)}>
              {t("garden.movePlaceAction")}
            </Button>
          )}
          {ui.manage && more.length > 0 && <MoreActions parent={place.id} items={more} />}
        </Flex>
      )}

      <Routines
        parent={place.id}
        routines={routines}
        suggestions={placeSuggestions(place.areaType).map((s) => ({ ...s, parent: place.id }))}
      />

      {lots.length === 0 ? (
        ui.manage &&
        !lawn && (
          <Flex>
            <Button icon={<Sprout />} onClick={() => ui.addPlant({ placeId: place.id })}>
              {t("garden.addHere")}
            </Button>
          </Flex>
        )
      ) : (
        <Section
          title={t("garden.detailPlants")}
          extra={
            ui.manage && (
              <Button icon={<Sprout />} onClick={() => ui.addPlant({ placeId: place.id })}>
                {t("garden.addHere")}
              </Button>
            )
          }
        >
          {active.length > 0 && (
            <Card styles={{ body: { padding: 0 } }}>{active.map((lot, i) => lotRow(lot, i, i === active.length - 1))}</Card>
          )}
          {finished.length > 0 && (
            <Collapse
              size="small"
              items={[
                {
                  key: "finished",
                  label: t("garden.finishedCount", { count: finished.length }),
                  children: (
                    <Card styles={{ body: { padding: 0 } }}>
                      {finished.map((lot, i) => lotRow(lot, i, i === finished.length - 1))}
                    </Card>
                  ),
                },
              ]}
            />
          )}
        </Section>
      )}

      {inner.length === 0 && place.areaType === "planter" && ui.manage && (
        <Flex>
          <Button icon={<Plus />} onClick={() => ui.addPlace({ within: place.id, areaType: "pot" })}>
            {t("garden.addPlaceInside")}
          </Button>
        </Flex>
      )}

      {inner.length > 0 && (
        <Section
          title={t("garden.detailInside")}
          extra={
            ui.manage && (
              <Button icon={<Plus />} onClick={() => ui.addPlace({ within: place.id, areaType: "pot" })}>
                {t("garden.addPlaceInside")}
              </Button>
            )
          }
        >
          <Card styles={{ body: { padding: 0 } }}>
              {inner.map((p, i) => {
                const meta = placeMeta(p.areaType);
                const plants = rows.filter((r): r is GardenRow<Lot> => r.kind === "lot" && r.parent === p.id && r.stage !== "finished");
                const due = rows
                  .filter((r): r is GardenRow<Routine> => r.kind === "routine" && r.parent === p.id)
                  .map((r) => nextDue(r, rows, today))
                  .sort((a, b) => a.inDays - b.inDays)[0];
                return (
                  <ListRow
                    key={p.id}
                    index={i}
                    divider={i < inner.length - 1}
                    leading={
                      <GardenThumb
                        photoId={coverEntry(rows, p.id)?.photoId}
                        alt={p.name}
                        icon={meta.icon}
                        color={meta.color}
                        size={token.controlHeight + token.marginXXS}
                      />
                    }
                    title={p.name}
                    meta={
                      <>
                        <span>{plants.map(plantName).join(", ") || t("garden.placeEmptyRow")}</span>
                        {due && <DueTag inDays={due.inDays} />}
                      </>
                    }
                    onOpen={() => ui.openDetail(p.id)}
                  />
                );
              })}
          </Card>
        </Section>
      )}

      <PhotoTimeline entries={cares} />

      {cares.length > 0 && (
        <Section title={t("garden.care")}>
          <Journal entries={cares} cover={cover} onCover={(photoId) => ui.run(() => setCover(actor, place.id, photoId))} />
        </Section>
      )}

      <Section
        title={t("garden.detailInfo")}
        extra={
          ui.manage && (
            <Button icon={<Pencil />} onClick={() => ui.editPlace(place.id)}>
              {t("garden.edit")}
            </Button>
          )
        }
      >
        <Flex wrap gap={token.marginXXS}>
          <Tag color="green">{t(placeMeta(place.areaType).label)}</Tag>
          {m2 > 0 && (
            <Tag>
              {place.width} × {place.length} cm ·{" "}
              {t("garden.surfaceM2", { m2: m2.toLocaleString(locale, { maximumFractionDigits: 2 }) })}
            </Tag>
          )}
          {place.sun > 0 && <Tag>{t("garden.sunHours", { n: place.sun })}</Tag>}
          {place.soil && <Tag>{place.soil}</Tag>}
        </Flex>
        {m2 === 0 && (lawn || routines.some((r) => r.task === "fertilize")) && (
          <Callout tone="neutral">{t("garden.measureHint")}</Callout>
        )}
        {place.notes && (
          <Typography.Paragraph type="secondary" style={{ margin: 0 }}>
            {place.notes}
          </Typography.Paragraph>
        )}
      </Section>

      {ui.manage && (
        <>
          <Divider style={{ margin: 0 }} />
          <Popconfirm title={t("garden.deletePlaceConfirm")} onConfirm={() => ui.run(() => removePlace(actor, place.id))}>
            <Button danger type="text" icon={<Trash2 />}>
              {t("garden.deletePlace")}
            </Button>
          </Popconfirm>
        </>
      )}
    </Flex>
  );
}

function PlantBody({ lot, cover }: { lot: GardenRow<Lot>; cover?: string }) {
  const { t, locale } = useI18n();
  const { token } = theme.useToken();
  const ui = useGardenUI();
  const actor = useCurrentUser();
  const { rows } = ui;
  const place = rows.find((r): r is GardenRow<Bed> => r.kind === "bed" && r.id === lot.parent);
  const today = dayjs().format("YYYY-MM-DD");
  const fmt = (date: string) => new Date(date + "T12:00:00").toLocaleDateString(locale);
  const history = relevantLotHistory(rows, place, lot);
  const crop = findCrop(lot.species);
  const finished = lot.stage === "finished";
  const perennial = isPerennial(lot);
  const expected = expectedHarvest(lot);
  const withheld = history
    .filter((e) => e.action === "apply" && e.date <= today && (e.parent === lot.id || e.affectedLots?.includes(lot.id)))
    .map((e) => harvestDate(e.date, e.waitDays ?? 0))
    .sort()
    .at(-1);
  const picks = history.filter((e) => e.action === "pick");
  const grams = picks.reduce((n, e) => n + (e.grams ?? 0), 0);
  const units = picks.reduce((n, e) => n + (e.units ?? 0), 0);
  const m2 = areaM2(lot);
  // La siembra continua es del lugar: se muestran acá las del mismo cultivo.
  const routines = rows.filter(
    (r): r is GardenRow<Routine> =>
      r.kind === "routine" &&
      (r.parent === lot.id ||
        (r.parent === lot.parent && r.task === "sow" && !!r.species && findCrop(r.species)?.id === crop?.id && !!crop)),
  );
  const neighbours = rows.filter(
    (r): r is GardenRow<Lot> => r.kind === "lot" && r.parent === lot.parent && r.id !== lot.id && r.stage !== "finished",
  );
  const stages = rows
    .filter((r): r is GardenRow<{ kind: "stageChange"; parent: string; stage: Stage; date: string }> => r.kind === "stageChange" && r.parent === lot.id)
    .sort((a, b) => a.createdAt - b.createdAt);
  const start = lot.propagation ? t(`garden.start.${lot.propagation}`) : t("garden.sown");
  const suggestions = plantSuggestions(lot, ui.region).map((s) => ({ ...s, parent: s.task === "sow" ? lot.parent : lot.id }));
  const can = actionsFor(rows, lot.id);
  const extra: Editor[] = can.filter((a) => a !== "water" && a !== "photo" && a !== "pick" && a !== "apply");
  const elapsed = Math.max(0, dayjs(today).diff(dayjs(lot.date), "day"));
  const pct = !perennial && lot.days > 0 ? Math.min(100, Math.round((elapsed / lot.days) * 100)) : undefined;

  return (
    <Flex vertical gap={token.marginLG}>
      <Flex vertical gap={token.marginXS}>
        <Typography.Text>{t("garden.startedHow", { how: start, date: fmt(lot.date) })}</Typography.Text>
        {lot.transplant && <Typography.Text>{t("garden.transplantOn", { date: fmt(lot.transplant) })}</Typography.Text>}
        {expected && !finished && (
          <Flex vertical gap={token.marginXXS}>
            <Typography.Text>
              {t("garden.expected", { date: fmt(expected) })} ·{" "}
              {dayjs(expected).diff(dayjs(today), "day") > 0
                ? t("garden.daysLeft", { n: dayjs(expected).diff(dayjs(today), "day") })
                : t("garden.readyToHarvest")}
            </Typography.Text>
            {pct !== undefined && (
              <Flex align="center" gap={token.marginXS}>
                <Progress
                  percent={pct}
                  showInfo={false}
                  size="small"
                  status={pct >= 100 ? "success" : "active"}
                  style={{ flex: 1, marginBottom: 0 }}
                />
                <Typography.Text type="secondary">
                  {t("garden.progressLabel", { elapsed: Math.min(elapsed, lot.days), total: lot.days })}
                </Typography.Text>
              </Flex>
            )}
          </Flex>
        )}
        {lot.notes && (
          <Typography.Paragraph type="secondary" style={{ margin: 0 }}>
            {lot.notes}
          </Typography.Paragraph>
        )}
      </Flex>

      {withheld && withheld > today && (
        <Callout tone="warning" title={t("garden.wait")}>
          {t("garden.firstHarvest", { date: fmt(withheld) })}
        </Callout>
      )}

      {!finished && (ui.manage || ui.helper) && (
        <Flex wrap gap={token.marginXS}>
          <Button type="primary" icon={<Droplets />} onClick={() => ui.water(lot.id)}>
            {t("garden.quickWater")}
          </Button>
          <Button icon={<Camera />} onClick={() => ui.record("photo", lot.id)}>
            {t("garden.photo")}
          </Button>
          {ui.manage && (
            <>
              {!perennial || crop ? (
                <Button icon={<Utensils />} onClick={() => ui.record("pick", lot.id)}>
                  {t("garden.pickAction")}
                </Button>
              ) : null}
              <Button icon={<FlaskConical />} onClick={() => ui.record("apply", lot.id)}>
                {t("garden.applyAction")}
              </Button>
              <Button icon={<ArrowRightLeft />} onClick={() => ui.move(lot.id)}>
                {t("garden.moveAction")}
              </Button>
              {extra.length > 0 && <MoreActions parent={lot.id} items={extra} />}
            </>
          )}
        </Flex>
      )}

      {ui.manage && (
        <Flex align="center" gap={token.marginXS} wrap>
          <Typography.Text>{t("garden.stageNow", { stage: t(`garden.${lot.stage}`) })}</Typography.Text>
          <Button size="small" onClick={() => ui.stage(lot.id)}>
            {t("garden.advanceStage")}
          </Button>
        </Flex>
      )}

      {!finished && <Routines parent={lot.id} routines={routines} suggestions={suggestions} />}

      {picks.length > 0 && (
        <Section title={t("garden.harvestsTitle")}>
          <Typography.Text strong>
            {m2 > 0
              ? t("garden.yield", {
                  g: grams,
                  u: units,
                  rate: ((grams * 10000) / (lot.width * lot.length)).toLocaleString(locale, { maximumFractionDigits: 1 }),
                })
              : t("garden.yieldNoArea", { g: grams, u: units })}
          </Typography.Text>
        </Section>
      )}

      <RelatedRecipes species={lot.species} />

      <PhotoTimeline entries={history} />

      {history.length > 0 && (
        <Section title={t("garden.care")}>
          <Journal entries={history} cover={cover} onCover={(photoId) => ui.run(() => setCover(actor, lot.id, photoId))} />
        </Section>
      )}

      {crop && !finished && (
        <Section
          title={t("garden.tips")}
          extra={<Button onClick={() => ui.openCrop(crop)}>{t("garden.viewCrop")}</Button>}
        >
          <CropFacts crop={crop} region={ui.region} compact />
        </Section>
      )}

      {neighbours.length > 0 && !finished && (
        <Section title={t("garden.companionsTitle")}>
          <Flex vertical gap={token.marginXS}>
            {neighbours.map((other) => {
              const match = pairing(lot.species, other.species);
              return (
                <Flex key={other.id} align="center" gap={token.marginXS} wrap>
                  <Tag color={match.label === "garden.goodPair" ? "success" : match.label === "garden.badPair" ? "warning" : "default"}>
                    {other.species} · {t(match.label)}
                  </Tag>
                  {match.guide && <Typography.Text>{t(match.guide)}</Typography.Text>}
                  {match.source && (
                    <Typography.Link href={match.source} target="_blank" rel="noreferrer">
                      {t("garden.source")}
                    </Typography.Link>
                  )}
                </Flex>
              );
            })}
          </Flex>
        </Section>
      )}

      {stages.length > 0 && (
        <Section title={t("garden.stageHistory")}>
          <Flex wrap gap={token.marginXXS}>
            {stages.map((s) => (
              <Tag key={s.id}>
                {fmt(s.date)} · {t(`garden.${s.stage}`)}
              </Tag>
            ))}
          </Flex>
        </Section>
      )}


      {ui.manage && (
        <>
          <Divider style={{ margin: 0 }} />
          <Flex wrap gap={token.marginXS}>
            <Button icon={<Pencil />} onClick={() => ui.editPlant(lot.id)}>
              {t("garden.edit")}
            </Button>
            <Popconfirm title={t("garden.deletePlantConfirm")} onConfirm={() => ui.run(() => removePlant(actor, lot.id))}>
              <Button danger type="text" icon={<Trash2 />}>
                {t("garden.deletePlant")}
              </Button>
            </Popconfirm>
          </Flex>
        </>
      )}
    </Flex>
  );
}

/** La foto de portada (o el color y el ícono), con el nombre, dónde está y cómo va. */
function DetailCover({ row, onClose }: { row: GardenRow<Bed> | GardenRow<Lot>; onClose: () => void }) {
  const { t } = useI18n();
  const { token } = theme.useToken();
  const ui = useGardenUI();
  const [open, setOpen] = useState(false);
  const entry = coverEntry(ui.rows, row.id);
  const photo = usePhotos("garden", entry?.id ?? null)?.find((p) => p.id === entry?.photoId);
  useEnsurePhoto(photo, "blob", "thumb");
  const full = useObjectUrl(photo?.blob, (photo?.id ?? "") + ":full");
  const thumb = useObjectUrl(photo?.thumb, (photo?.id ?? "") + ":thumb");
  const src = full ?? thumb ?? undefined;
  const today = dayjs().format("YYYY-MM-DD");
  const due = ui.rows
    .filter((r): r is GardenRow<Routine> => r.kind === "routine" && r.parent === row.id)
    .map((r) => nextDue(r, ui.rows, today))
    .sort((a, b) => a.inDays - b.inDays)[0];
  const name = row.kind === "bed" ? row.name : plantName(row);
  const meta = row.kind === "bed" ? placeMeta(row.areaType) : { icon: Sprout, color: "green" as const };
  let subtitle: ReactNode = null;
  let tags: ReactNode = null;
  if (row.kind === "bed") {
    const container = ancestors(ui.rows, row.id)[0];
    const plants = ui.rows.filter((r): r is GardenRow<Lot> => r.kind === "lot" && r.parent === row.id && r.stage !== "finished");
    subtitle = container ? t("garden.placeInside", { place: container.name }) : plants.map(plantName).join(", ") || null;
    tags = (
      <>
        {due && <DueTag inDays={due.inDays} />}
        <Tag color="green">{t(placeMeta(row.areaType).label)}</Tag>
      </>
    );
  } else {
    const place = ui.rows.find((r): r is GardenRow<Bed> => r.kind === "bed" && r.id === row.parent);
    subtitle = place && (
      <>
        {t("garden.inPlace")}{" "}
        <Typography.Link onClick={() => ui.openDetail(place.id)}>
          {[...ancestors(ui.rows, place.id)].reverse().map((p) => p.name).concat(place.name).join(" › ")}
        </Typography.Link>
      </>
    );
    tags = (
      <>
        {due && <DueTag inDays={due.inDays} />}
        <Tag color={row.stage === "finished" ? "default" : "blue"}>{t(`garden.${row.stage}`)}</Tag>
        <Tag>{t(`garden.lifecycle.${isPerennial(row) ? "perennial" : "seasonal"}`)}</Tag>
        {row.plantCount && <Tag>{t("garden.plantsCountLabel", { n: row.plantCount })}</Tag>}
      </>
    );
  }
  return (
    <>
      <PhotoCover
        src={src}
        alt={t("garden.coverAlt", { name })}
        icon={meta.icon}
        color={meta.color}
        title={name}
        subtitle={subtitle}
        tags={tags}
        onOpen={src ? () => setOpen(true) : undefined}
        fadeTo={token.colorBgElevated}
        bleed={token.paddingLG}
        actions={
          <Button
            shape="circle"
            icon={<X />}
            aria-label={t("common.close")}
            onClick={onClose}
            style={{ background: token.colorBgMask, color: token.colorTextLightSolid, border: "none", backdropFilter: "blur(6px)" }}
          />
        }
      />
      {src && (
        <Image
          src={src}
          alt={t("garden.coverAlt", { name })}
          style={{ display: "none" }}
          preview={{ src, open, onOpenChange: setOpen }}
        />
      )}
    </>
  );
}

/**
 * Ficha de un lugar o de una planta: la portada con su foto, lo de todos los días arriba, la
 * bitácora después y los datos de referencia al final.
 */
export function GardenDetail({ id, onClose }: { id?: string; onClose: () => void }) {
  const { token } = theme.useToken();
  const screens = Grid.useBreakpoint();
  const ui = useGardenUI();
  const row = ui.rows.find((r) => r.id === id);
  const shown = row?.kind === "bed" || row?.kind === "lot" ? row : undefined;
  const cover = shown ? coverEntry(ui.rows, shown.id)?.photoId : undefined;
  return (
    <Drawer
      open={!!shown}
      onClose={onClose}
      size={screens.sm ? 520 : "100%"}
      destroyOnHidden
      closable={false}
      title={null}
    >
      {shown && (
        <Reveal key={shown.id}>
          <Flex vertical gap={token.marginLG}>
            <DetailCover row={shown} onClose={onClose} />
            {shown.kind === "bed" ? <PlaceBody place={shown} cover={cover} /> : <PlantBody lot={shown} cover={cover} />}
          </Flex>
        </Reveal>
      )}
    </Drawer>
  );
}
