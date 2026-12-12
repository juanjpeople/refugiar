"use client";

import {
  App,
  Button,
  Card,
  Checkbox,
  Col,
  Dropdown,
  Flex,
  Image,
  Input,
  Modal,
  Popconfirm,
  Row,
  Select,
  Spin,
  Switch,
  Tabs,
  Tag,
  Typography,
  theme,
} from "antd";
import dayjs from "dayjs";
import {
  CalendarCheck,
  Camera,
  Droplets,
  FlaskConical,
  History,
  MapPin,
  NotebookPen,
  Pencil,
  Plus,
  Scissors,
  Sprout,
  Tag as TagIcon,
  Trash2,
  Users,
  Utensils,
} from "lucide-react";
import { useSearchParams } from "next/navigation";
import { useRef, useState } from "react";
import { Reveal, Stagger } from "@/components/motion";
import {
  Callout,
  EmptyState,
  FilterChips,
  GardenMap,
  IconTile,
  PageHeader,
  SectionHeader,
  StatTile,
} from "@/components/ui";
import { useEnsurePhoto, useObjectUrl, usePhotos } from "@/features/media/hooks";
import { useI18n } from "@/i18n";
import type { MessageKey } from "@/i18n/translate";
import type { AppearanceColor } from "@/lib/appearance";
import { can } from "@/lib/auth/permissions";
import { useCurrentUser, useMembersStore } from "@/lib/auth/session";
import { getErrorMessage } from "@/lib/errors";
import { getSyncLink } from "@/lib/sync/middleware";
import {
  actions,
  areaM2,
  formatReadableDose,
  harvestDate,
  regions,
  stages,
  type Action,
  type AreaType,
  type GardenData,
  type GardenRow,
  type Stage,
} from "../domain";
import { useGarden } from "../hooks";
import { neighbours, pairing, planner, relevantLotHistory, seedLife } from "../reference";
import { addGardenRecord, advanceStage, quickSow, recordTransplant, removeCare, setGardenHelper } from "../service";
import { findCrop, type Crop } from "../crops";
import { CalendarGuide } from "./CalendarGuide";
import { CropFacts, CropSheet } from "./CropCard";
import { GardenToday } from "./GardenToday";
import { GardenLibrary } from "./GardenLibrary";
import { GardenReview } from "./GardenReview";
import { PlantedOverview } from "./PlantedOverview";
import { QuickSow } from "./QuickSow";
import { RecordForm, type Editor } from "./RecordForm";

type CareFilter = "all" | "water" | "apply" | "mow" | "pick" | "photo" | "other";

const AREA_KEY: Record<AreaType, MessageKey> = {
  bed: "garden.sectorBed",
  lawn: "garden.sectorLawn",
  pot: "garden.sectorPot",
  orchard: "garden.sectorOrchard",
};

function actionIcon(action: Action) {
  switch (action) {
    case "water":
      return Droplets;
    case "mow":
      return Scissors;
    case "apply":
      return FlaskConical;
    case "photo":
      return Camera;
    case "pick":
    case "taste":
      return Utensils;
    default:
      return NotebookPen;
  }
}

function actionColor(action: Action): AppearanceColor {
  switch (action) {
    case "water":
      return "blue";
    case "mow":
      return "green";
    case "apply":
      return "gold";
    case "pest":
      return "red";
    case "pick":
    case "taste":
      return "green";
    default:
      return "geekblue";
  }
}

function JournalPhoto({ id, eventId }: { id: string; eventId: string }) {
  const { t } = useI18n();
  const [open, setOpen] = useState(false);
  const photo = usePhotos("garden", eventId)?.find((row) => row.id === id);
  useEnsurePhoto(photo, "thumb");
  useEnsurePhoto(open ? photo : undefined, "blob");
  const thumb = useObjectUrl(photo?.thumb, id + ":thumb");
  const full = useObjectUrl(photo?.blob, id + ":full");
  const { token } = theme.useToken();
  return (
    <Flex vertical align="start" gap={token.marginXXS}>
      <Image
        src={thumb ?? undefined}
        width={token.controlHeightLG * 2}
        alt={t("garden.photos")}
        preview={{ src: full ?? thumb ?? undefined, open, onOpenChange: setOpen }}
      />
      {photo && !photo.uploaded && getSyncLink() && (
        <Typography.Text type="secondary">{t("garden.photoPending")}</Typography.Text>
      )}
    </Flex>
  );
}

export function GardenPage() {
  const id = useSearchParams()?.get("id") ?? "";
  const actor = useCurrentUser();
  return actor && <GardenDashboard key={actor.id + "|" + id} initialId={id} />;
}

function GardenDashboard({ initialId }: { initialId: string }) {
  const { t, locale } = useI18n();
  const { token } = theme.useToken();
  const { message } = App.useApp();
  const actor = useCurrentUser();
  const members = useMembersStore((s) => s.members);
  const rows = useGarden();
  const [tab, setTab] = useState("beds");
  const [bedId, setBed] = useState("");
  const [lotId, setLot] = useState("");
  const [careFilter, setCareFilter] = useState<CareFilter>("all");
  const [suggested, setSuggested] = useState<Record<string, unknown>>();
  const [editingId, setEditingId] = useState<string>();
  const [bedEntry, setBedEntry] = useState(false);
  const [editor, setEditor] = useState<Editor>();
  const [stagePrompt, setStagePrompt] = useState<{
    mode: "stage" | "transplant";
    lotId: string;
    stage: Stage;
    date: string;
    markTransplant: boolean;
  }>();
  const [limit, setLimit] = useState(20);
  const saving = useRef(false);
  const camera = useRef<HTMLInputElement>(null);
  const [cameraFile, setCameraFile] = useState<File>();
  const [cropOpen, setCropOpen] = useState<Crop>();
  const [sowing, setSowing] = useState<{ placeId?: string }>();

  function recordAction(key: Editor, onBed = false) {
    setBedEntry(onBed);
    setCameraFile(undefined);
    setEditor(key);
    if (key === "photo" && camera.current) {
      camera.current.value = "";
      camera.current.click();
    }
  }

  if (!actor || !rows) return <Spin />;

  const manage = can(actor, "garden.manage");
  const grant = rows.find((row) => row.kind === "grant" && row.id === "grant:" + actor.id);
  const helper = actor.role === "kid" && grant?.kind === "grant" && grant.enabled;
  const beds = rows.filter((r) => r.kind === "bed");
  const linked = rows.find((r) => r.id === initialId);
  const bed =
    beds.find((r) => r.id === (bedId || (linked?.kind === "lot" ? linked.parent : initialId))) ?? beds[0];
  const lots = rows.filter((r) => r.kind === "lot").filter((r) => r.parent === bed?.id);
  const lot =
    lots.find((r) => r.id === (lotId || initialId)) ?? lots.find((r) => r.stage !== "finished") ?? lots[0];

  const today = dayjs().format("YYYY-MM-DD");
  const allLots = rows.filter((r) => r.kind === "lot");
  const allCares = rows.filter((r) => r.kind === "care");

  const activeLotsCount = allLots.filter((l) => l.stage !== "finished").length;
  const earlyLotsCount = allLots.filter(
    (l) => l.stage !== "finished" && ["seed", "germination", "seedling"].includes(l.stage),
  ).length;
  const carenciaLotsCount = allLots.filter((l) => {
    if (l.stage === "finished") return false;
    return allCares.some(
      (e) =>
        e.action === "apply" &&
        e.date <= today &&
        (e.parent === l.id || e.affectedLots?.includes(l.id)) &&
        harvestDate(e.date, e.waitDays ?? 0) > today,
    );
  }).length;
  const totalSurfaceM2 = beds.reduce((sum, b) => sum + areaM2(b), 0);
  const totalHarvestGrams = allCares.reduce((sum, c) => sum + (c.grams ?? 0), 0);
  const totalHarvestUnits = allCares.reduce((sum, c) => sum + (c.units ?? 0), 0);
  const totalHarvestCuts = allCares.filter((c) => c.action === "pick").length;

  const history = relevantLotHistory(rows, bed, lot);
  const filteredHistory = history.filter((e) => {
    if (careFilter === "all") return true;
    if (careFilter === "other") return !["water", "apply", "mow", "pick", "photo"].includes(e.action);
    return e.action === careFilter;
  });

  const withheldUntil =
    lot &&
    history
      .filter(
        (e) =>
          e.action === "apply" &&
          e.date <= today &&
          (e.parent === lot.id || e.affectedLots?.includes(lot.id)),
      )
      .map((e) => harvestDate(e.date, e.waitDays ?? 0))
      .sort()
      .at(-1);

  const packets = rows.filter((r) => r.kind === "packet");
  const grams = history.filter((r) => r.action === "pick").reduce((n, r) => n + (r.grams ?? 0), 0);
  const units = history.filter((r) => r.action === "pick").reduce((n, r) => n + (r.units ?? 0), 0);
  const fmtDate = (date: string) => new Date(date + "T12:00:00").toLocaleDateString(locale);

  async function run<T>(fn: () => Promise<T>, silent = false): Promise<T | undefined> {
    if (saving.current) return undefined;
    saving.current = true;
    try {
      const result = await fn();
      if (!silent) message.success(t("garden.saved"));
      return result;
    } catch (error) {
      message.error(getErrorMessage(error, t));
      return undefined;
    } finally {
      saving.current = false;
    }
  }

  const save = async (data: GardenData, file?: File) => {
    await run(async () => {
      const id = await addGardenRecord(actor, data, file, editingId);
      if (data.kind === "bed") {
        setBed(id);
        setLot("");
      }
      if (data.kind === "lot") setLot(id);
      setEditor(undefined);
      setBedEntry(false);
      setEditingId(undefined);
      setSuggested(undefined);
      setCameraFile(undefined);
    });
  };

  async function quickWater(parentId: string) {
    const createdId = await run(
      () =>
        addGardenRecord(actor, {
          kind: "care",
          parent: parentId,
          action: "water",
          date: today,
          note: "",
        }),
      true,
    );
    if (!createdId) return;
    message.open({
      type: "success",
      duration: 5,
      content: (
        <Flex align="center" gap={token.marginXS}>
          <span>{t("garden.saved")}</span>
          {manage && (
            <Button
              size="small"
              type="link"
              onClick={() => {
                void run(async () => {
                  await removeCare(actor, createdId);
                }, true).then((ok) => {
                  if (ok !== undefined) message.info(t("garden.undone"));
                });
              }}
            >
              {t("garden.undo")}
            </Button>
          )}
        </Flex>
      ),
    });
  }

  const selectBed = (id: string) => {
    setBed(id);
    setLot("");
    setLimit(20);
  };

  const selectLot = (id: string) => {
    setLot(id);
    setLimit(20);
  };

  const nextStageOf = lot
    ? stages[stages.indexOf(lot.stage) + 1]
    : undefined;

  const isLawn = bed?.areaType === "lawn";
  const settings = rows.find((r) => r.kind === "settings");
  const region = (settings?.kind === "settings" && settings.region) || regions[0];
  const lotCrop = lot ? findCrop(lot.species) : undefined;

  const garden = (
    <Flex vertical gap={token.margin}>
      {manage && (
        <Button type="primary" size="large" block icon={<Sprout />} onClick={() => setSowing({})}>
          {t("garden.quick.title")}
        </Button>
      )}
      <GardenToday
        rows={rows}
        region={region}
        openLot={(bId, lId) => {
          setBed(bId);
          setLot(lId);
          setLimit(20);
        }}
        openCalendar={() => setTab("guide")}
        openMaterials={() => setTab("materials")}
      />
      {!bed ? (
        <Card>
          <EmptyState
            icon={Sprout}
            title={t("garden.emptyTitle")}
            description={t("garden.emptyDescription")}
            action={
              manage && (
                <Flex vertical gap={token.marginXS} align="center">
                  <Button type="primary" size="large" icon={<Sprout />} onClick={() => setSowing({})}>
                    {t("garden.quick.title")}
                  </Button>
                  <Button icon={<Plus />} onClick={() => setEditor("bed")}>
                    {t("garden.newBed")}
                  </Button>
                </Flex>
              )
            }
          />
        </Card>
      ) : (
        <>
          <Card>
            <Flex vertical gap={token.marginSM}>
              <SectionHeader
                icon={MapPin}
                color="green"
                title={t("garden.map")}
                description={t("garden.surfaceM2", {
                  m2: totalSurfaceM2.toLocaleString(locale, { maximumFractionDigits: 1 }),
                })}
              />
              <GardenMap
                plots={beds.map((b) => ({
                  ...b,
                  subtitle: `${areaM2(b).toLocaleString(locale, { maximumFractionDigits: 1 })} m²`,
                }))}
                label={t("garden.map")}
                selected={bed.id}
                onSelect={selectBed}
              />
              {beds.length <= 6 ? (
                <FilterChips
                  label={t("garden.bed")}
                  value={bed.id}
                  onChange={selectBed}
                  options={beds.map((b, i) => ({
                    value: b.id,
                    label: `${i + 1} · ${b.name}`,
                    color: b.areaType === "lawn" ? ("green" as const) : undefined,
                  }))}
                />
              ) : (
                <Select
                  aria-label={t("garden.bed")}
                  value={bed.id}
                  onChange={selectBed}
                  options={beds.map((b, i) => ({ value: b.id, label: `${i + 1} · ${b.name}` }))}
                />
              )}
            </Flex>
          </Card>

          <Card>
            <Flex vertical gap={token.margin}>
              <SectionHeader
                icon={isLawn ? Scissors : Sprout}
                color="green"
                title={bed.name}
                description={
                  t("garden.detail", {
                    width: bed.width,
                    length: bed.length,
                    sun: bed.sun,
                  }) +
                  (bed.soil ? " · " + bed.soil : "") +
                  " · " +
                  t("garden.surfaceM2", {
                    m2: areaM2(bed).toLocaleString(locale, { maximumFractionDigits: 2 }),
                  })
                }
                extra={
                  manage && (
                    <Button
                      icon={<Pencil />}
                      onClick={() => {
                        setEditingId(bed.id);
                        setEditor("bed");
                      }}
                    >
                      {t("garden.edit")}
                    </Button>
                  )
                }
              />

              <Flex wrap gap={token.marginXXS}>
                <Tag color="green">{t(AREA_KEY[bed.areaType ?? "bed"])}</Tag>
                <Tag>
                  {t("garden.surfaceM2", {
                    m2: areaM2(bed).toLocaleString(locale, { maximumFractionDigits: 2 }),
                  })}
                </Tag>
              </Flex>

              {bed.notes && (
                <Typography.Paragraph type="secondary" style={{ margin: 0 }}>
                  {bed.notes}
                </Typography.Paragraph>
              )}

              {isLawn && manage && (
                <Flex vertical gap={token.marginSM}>
                  <Callout tone="neutral" icon={Scissors} title={t("garden.lawnActions")}>
                    {t("garden.lawnHint")}
                  </Callout>
                  <Flex wrap gap={token.marginXS}>
                    <Button
                      type="primary"
                      size="large"
                      icon={<Scissors />}
                      onClick={() => recordAction("mow", true)}
                    >
                      {t("garden.mow")}
                    </Button>
                    <Button size="large" icon={<Droplets />} onClick={() => void quickWater(bed.id)}>
                      {t("garden.quickWater")}
                    </Button>
                    <Button
                      size="large"
                      icon={<FlaskConical />}
                      onClick={() => recordAction("apply", true)}
                    >
                      {t("garden.apply")}
                    </Button>
                    <Button size="large" icon={<Camera />} onClick={() => recordAction("photo", true)}>
                      {t("garden.photo")}
                    </Button>
                    <Dropdown
                      trigger={["click"]}
                      menu={{
                        items: [
                          { key: "note", label: t("garden.note") },
                          { key: "pest", label: t("garden.pest") },
                          { key: "newLot", label: t("garden.newLot") },
                        ],
                        onClick: ({ key }) => {
                          if (key === "newLot") {
                            setSowing({ placeId: bed.id });
                          } else {
                            recordAction(key as Editor, true);
                          }
                        },
                      }}
                    >
                      <Button size="large">{t("garden.moreActions")}</Button>
                    </Dropdown>
                  </Flex>
                </Flex>
              )}

              {!isLawn && manage && (
                <Flex wrap gap={token.marginXS}>
                  <Button
                    type="primary"
                    icon={<Plus />}
                    onClick={() => setSowing({ placeId: bed.id })}
                  >
                    {t("garden.newLot")}
                  </Button>
                  <Dropdown
                    trigger={["click"]}
                    menu={{
                      items: actions
                        .filter((a) => a !== "pick" && a !== "taste")
                        .map((key) => ({ key, label: t(`garden.${key}`) })),
                      onClick: ({ key }) => {
                        if (key === "water") void quickWater(bed.id);
                        else recordAction(key as Editor, true);
                      },
                    }}
                  >
                    <Button>{t("garden.bedRecord")}</Button>
                  </Dropdown>
                </Flex>
              )}

              {lots.length > 0 ? (
                <>
                  {lots.some((l) => l.stage !== "finished" && !l.loose) && (
                  <GardenMap
                    bounds={bed}
                    label={t("garden.lots")}
                    plots={lots
                      .filter((l) => l.stage !== "finished" && !l.loose)
                      .map((l) => ({
                        ...l,
                        name: l.species,
                        areaType: bed.areaType,
                        subtitle: t(`garden.${l.stage}`),
                      }))}
                    selected={lot?.id}
                    onSelect={selectLot}
                  />
                  )}
                  {lots.length <= 6 ? (
                    <FilterChips
                      label={t("garden.lot")}
                      value={lot?.id ?? ""}
                      onChange={selectLot}
                      options={lots.map((l) => ({
                        value: l.id,
                        label: [l.species, fmtDate(l.date)].join(" · "),
                        color: l.stage === "finished" ? undefined : ("green" as const),
                      }))}
                    />
                  ) : (
                    <Select
                      aria-label={t("garden.lot")}
                      value={lot?.id}
                      onChange={selectLot}
                      options={lots.map((l) => ({
                        value: l.id,
                        label: [l.species, l.variety, fmtDate(l.date), t(`garden.${l.stage}`)]
                          .filter(Boolean)
                          .join(" · "),
                      }))}
                    />
                  )}
                </>
              ) : (
                !isLawn && <EmptyState icon={Sprout} title={t("garden.emptyLot")} />
              )}
            </Flex>
          </Card>
        </>
      )}

      {lot && (
        <Card>
          <Flex vertical gap={token.margin}>
            <SectionHeader
              icon={Sprout}
              color="green"
              title={[lot.species, lot.variety].filter(Boolean).join(" · ")}
              description={lot.loose ? t("garden.loose") : t("garden.area", { w: lot.width, h: lot.length })}
              extra={
                manage && (
                  <Button
                    icon={<Pencil />}
                    onClick={() => {
                      setEditingId(lot.id);
                      setEditor("lot");
                    }}
                  >
                    {t("garden.edit")}
                  </Button>
                )
              }
            />

            <Flex wrap gap={token.marginXXS}>
              <Tag color={lot.stage === "finished" ? "default" : "blue"}>{t(`garden.${lot.stage}`)}</Tag>
              <Tag>{t(`garden.${lot.group}`)}</Tag>
              {lot.propagation && <Tag color="green">{t(`garden.${lot.propagation}`)}</Tag>}
              {lot.plantCount && <Tag>{t("garden.plantsCountLabel", { n: lot.plantCount })}</Tag>}
              <Tag>
                {t("garden.surfaceM2", {
                  m2: areaM2(lot).toLocaleString(locale, { maximumFractionDigits: 2 }),
                })}
              </Tag>
            </Flex>

            {withheldUntil && withheldUntil > today && (
              <Callout tone="warning" title={t("garden.wait")}>
                {t("garden.firstHarvest", { date: fmtDate(withheldUntil) })}
              </Callout>
            )}

            <Flex vertical gap={token.marginXXS}>
              <Typography.Text>{t("garden.sownOn", { date: fmtDate(lot.date) })}</Typography.Text>
              <Flex align="center" gap={token.marginXS} wrap>
                <Typography.Text>
                  {lot.transplant
                    ? t("garden.transplantOn", { date: fmtDate(lot.transplant) })
                    : t("garden.noTransplant")}
                </Typography.Text>
                {manage && !lot.transplant && (
                  <Button
                    size="small"
                    icon={<CalendarCheck />}
                    onClick={() =>
                      setStagePrompt({
                        mode: "transplant",
                        lotId: lot.id,
                        stage: lot.stage,
                        date: today,
                        markTransplant: true,
                      })
                    }
                  >
                    {t("garden.recordTransplant")}
                  </Button>
                )}
              </Flex>
              <Typography.Text>
                {t("garden.expected", { date: fmtDate(harvestDate(lot.date, lot.days)) })}
              </Typography.Text>
              <Typography.Text strong>
                {t("garden.yield", {
                  g: grams,
                  u: units,
                  rate: ((grams * 10000) / (lot.width * lot.length)).toLocaleString(locale, {
                    maximumFractionDigits: 1,
                  }),
                })}
              </Typography.Text>
              {lot.notes && (
                <Typography.Paragraph type="secondary" style={{ margin: 0 }}>
                  {lot.notes}
                </Typography.Paragraph>
              )}
            </Flex>

            {lotCrop && lot.stage !== "finished" && (
              <Card size="small" title={t("garden.tips")}>
                <Flex vertical gap={token.marginSM} align="start">
                  <CropFacts crop={lotCrop} region={region} compact />
                  <Button onClick={() => setCropOpen(lotCrop)}>{t("garden.viewCrop")}</Button>
                </Flex>
              </Card>
            )}

            {lots
              .filter(
                (l) =>
                  l.id !== lot.id &&
                  l.stage !== "finished" &&
                  lot.stage !== "finished" &&
                  !l.loose &&
                  !lot.loose &&
                  neighbours(lot, l),
              )
              .map((other) => {
                const match = pairing(lot.species, other.species);
                return (
                  <Flex key={other.id} align="center" gap={token.marginXS} wrap>
                    <Tag
                      color={
                        match.label === "garden.goodPair"
                          ? "success"
                          : match.label === "garden.badPair"
                            ? "warning"
                            : "default"
                      }
                    >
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

            {rows.some((r) => r.kind === "stageChange" && r.parent === lot.id) && (
              <Flex vertical gap={token.marginXXS}>
                <Typography.Text strong type="secondary">
                  {t("garden.stageHistory")}
                </Typography.Text>
                <Flex wrap gap={token.marginXXS}>
                  {rows
                    .filter(
                      (r): r is GardenRow<{ kind: "stageChange"; parent: string; stage: Stage; date: string }> =>
                        r.kind === "stageChange" && r.parent === lot.id,
                    )
                    .sort((a, b) => a.createdAt - b.createdAt)
                    .map((s) => (
                      <Tag key={s.id}>
                        {fmtDate(s.date)} · {t(`garden.${s.stage}`)}
                      </Tag>
                    ))}
                </Flex>
              </Flex>
            )}

            {manage && lot.stage !== "finished" && (
              <Flex wrap gap={token.marginXS} align="center">
                {nextStageOf && (
                  <Button
                    onClick={() =>
                      setStagePrompt({
                        mode: "stage",
                        lotId: lot.id,
                        stage: nextStageOf,
                        date: today,
                        markTransplant: !lot.transplant && nextStageOf === "growth",
                      })
                    }
                  >
                    {t("garden.nextStage", { stage: t(`garden.${nextStageOf}`) })}
                  </Button>
                )}
                <Select
                  aria-label={t("garden.stage")}
                  value={lot.stage}
                  options={stages.map((value, i) => ({
                    value,
                    label: t(`garden.${value}`),
                    disabled: i < stages.indexOf(lot.stage),
                  }))}
                  onChange={(stage) =>
                    setStagePrompt({
                      mode: "stage",
                      lotId: lot.id,
                      stage,
                      date: today,
                      markTransplant: !lot.transplant && stage === "growth",
                    })
                  }
                />
              </Flex>
            )}

            {(manage || helper) && (
              <Flex wrap gap={token.marginXS}>
                <Button
                  type="primary"
                  size="large"
                  icon={<Droplets />}
                  onClick={() => void quickWater(lot.id)}
                >
                  {t("garden.quickWater")}
                </Button>
                <Button size="large" icon={<Camera />} onClick={() => recordAction("photo", false)}>
                  {t("garden.photo")}
                </Button>
                <Dropdown
                  trigger={["click"]}
                  menu={{
                    items: actions
                      .filter((key) => (manage ? key !== "mow" : key === "water" || key === "photo"))
                      .map((key) => ({ key, label: t(`garden.${key}`) })),
                    onClick: ({ key }) => recordAction(key as Editor, false),
                  }}
                >
                  <Button size="large">{t("garden.moreActions")}</Button>
                </Dropdown>
              </Flex>
            )}
          </Flex>
        </Card>
      )}

      {(bed || lot) && (
        <Flex vertical gap={token.marginSM}>
          <SectionHeader icon={History} color="blue" title={t("garden.care")} />
          <FilterChips
            label={t("garden.care")}
            value={careFilter}
            onChange={setCareFilter}
            options={[
              { value: "all", label: t("garden.filterAll") },
              { value: "water", label: t("garden.filterWater"), color: "blue" },
              { value: "apply", label: t("garden.filterApply"), color: "gold" },
              { value: "mow", label: t("garden.filterMow"), color: "green" },
              { value: "pick", label: t("garden.filterPick"), color: "green" },
              { value: "photo", label: t("garden.filterPhoto") },
              { value: "other", label: t("garden.filterOther") },
            ]}
          />
          {filteredHistory.length === 0 ? (
            <Card>
              <EmptyState icon={History} title={t("garden.emptyCare")} />
            </Card>
          ) : (
            filteredHistory.slice(0, limit).map((entry) => (
              <Card key={entry.id} size="small">
                <Flex vertical gap={token.marginXS}>
                  <Flex justify="space-between" align="flex-start" gap={token.marginXS}>
                    <Flex align="center" gap={token.marginSM}>
                      <IconTile icon={actionIcon(entry.action)} color={actionColor(entry.action)} size={36} />
                      <Flex vertical>
                        <Typography.Text strong>{t(`garden.${entry.action}`)}</Typography.Text>
                        <Typography.Text type="secondary">
                          {fmtDate(entry.date)} · {members?.find((m) => m.id === entry.createdBy)?.name}
                        </Typography.Text>
                      </Flex>
                    </Flex>
                    {manage && (
                      <Popconfirm
                        title={t("garden.confirm")}
                        onConfirm={() => run(() => removeCare(actor, entry.id))}
                      >
                        <Button type="text" icon={<Trash2 />} aria-label={t("garden.remove")} />
                      </Popconfirm>
                    )}
                  </Flex>
                  {entry.volumeLiters !== undefined && (
                    <Typography.Text>
                      {t("garden.volumeLiters")}: {entry.volumeLiters} L
                    </Typography.Text>
                  )}
                  {entry.cutHeightCm !== undefined && (
                    <Typography.Text>
                      {t("garden.cutHeightLabel", { cm: entry.cutHeightCm })}
                    </Typography.Text>
                  )}
                  {entry.measurements?.map((m) => (
                    <Typography.Text key={m.fieldId}>
                      {m.name} · {m.value} {m.unit}
                    </Typography.Text>
                  ))}
                  {entry.note && <Typography.Text>{entry.note}</Typography.Text>}
                  {entry.action === "apply" && (
                    <Typography.Text>
                      {entry.product} ·{" "}
                      {entry.unit && entry.basis && entry.rate
                        ? `${formatReadableDose(entry.rate, entry.basis, entry.unit, locale)} (${entry.rate} ${entry.unit} × ${entry.basis} ${entry.unit.split("/")[1]})`
                        : entry.dose}{" "}
                      ·{" "}
                      {(entry.waitDays ?? 0) > 0
                        ? t("garden.firstHarvest", { date: fmtDate(harvestDate(entry.date, entry.waitDays ?? 0)) })
                        : t("garden.noWaitDays")}
                    </Typography.Text>
                  )}
                  {entry.action === "pick" && (
                    <Typography.Text>
                      {[entry.grams && `${entry.grams} g`, entry.units && `${entry.units} ${t("garden.units")}`]
                        .filter(Boolean)
                        .join(" · ")}
                    </Typography.Text>
                  )}
                  {entry.action === "taste" && (
                    <Typography.Text>
                      {[entry.flavor, entry.texture, entry.aroma].filter(Boolean).join(" · ")}
                    </Typography.Text>
                  )}
                  {entry.photoId && <JournalPhoto eventId={entry.id} id={entry.photoId} />}
                </Flex>
              </Card>
            ))
          )}
          {filteredHistory.length > limit && (
            <Button onClick={() => setLimit(limit + 20)}>{t("garden.next")}</Button>
          )}
        </Flex>
      )}
    </Flex>
  );

  return (
    <Reveal>
      <Flex vertical gap={token.marginLG}>
        <input
          hidden
          ref={camera}
          type="file"
          accept="image/*"
          capture="environment"
          onChange={(e) => setCameraFile(e.target.files?.[0])}
        />
        <PageHeader
          title={t("garden.title")}
          description={t("garden.description")}
          extra={
            manage && (
              <Button type="primary" icon={<Plus />} onClick={() => setEditor("bed")}>
                {t("garden.newBed")}
              </Button>
            )
          }
        />

        <Stagger>
          <Row gutter={[token.marginSM, token.marginSM]}>
            <Col xs={12} md={6}>
              <StatTile
                label={t("garden.kpiSectors")}
                value={beds.length}
                tone="primary"
                hint={t("garden.surfaceM2", {
                  m2: totalSurfaceM2.toLocaleString(locale, { maximumFractionDigits: 1 }),
                })}
              />
            </Col>
            <Col xs={12} md={6}>
              <StatTile
                label={t("garden.kpiActiveCrops")}
                value={activeLotsCount}
                tone="success"
                hint={t("garden.kpiEarlyStage", { n: earlyLotsCount })}
              />
            </Col>
            <Col xs={12} md={6}>
              <StatTile
                label={t("garden.kpiCarencia")}
                value={carenciaLotsCount}
                tone={carenciaLotsCount > 0 ? "warning" : "neutral"}
                hint={
                  carenciaLotsCount > 0 ? t("garden.kpiCarenciaHint") : t("garden.kpiNoCarenciaHint")
                }
              />
            </Col>
            <Col xs={12} md={6}>
              <StatTile
                label={t("garden.kpiHarvested")}
                value={totalHarvestGrams}
                suffix="g"
                tone="neutral"
                hint={t("garden.kpiHarvestHint", { n: totalHarvestCuts, u: totalHarvestUnits })}
              />
            </Col>
          </Row>
        </Stagger>

        <Tabs
          activeKey={tab}
          onChange={setTab}
          items={[
            { key: "beds", label: t("garden.beds"), children: garden },
            {
              key: "species",
              label: t("garden.plantedTab"),
              children: (
                <PlantedOverview
                  rows={rows}
                  onSelectLot={(bId, lId) => {
                    setBed(bId);
                    setLot(lId);
                    setLimit(20);
                    setTab("beds");
                  }}
                />
              ),
            },
            {
              key: "packets",
              label: t("garden.packets"),
              children: (
                <Flex vertical gap={token.margin}>
                  <SectionHeader
                    icon={TagIcon}
                    color="green"
                    title={t("garden.packets")}
                    extra={
                      manage && (
                        <Button type="primary" icon={<Plus />} onClick={() => setEditor("packet")}>
                          {t("garden.newPacket")}
                        </Button>
                      )
                    }
                  />
                  {packets.length === 0 ? (
                    <Card>
                      <EmptyState icon={TagIcon} title={t("garden.emptyPackets")} />
                    </Card>
                  ) : (
                    packets.map((p) => {
                      const remaining =
                        p.count -
                        rows.reduce(
                          (n, r) => n + (r.kind === "lot" && r.packet === p.id ? (r.used ?? 0) : 0),
                          0,
                        );
                      return (
                        <Card
                          key={p.id}
                          extra={
                            manage && (
                              <Button
                                icon={<Pencil />}
                                onClick={() => {
                                  setEditingId(p.id);
                                  setEditor("packet");
                                }}
                              >
                                {t("garden.edit")}
                              </Button>
                            )
                          }
                          title={[p.species, p.variety].filter(Boolean).join(" · ")}
                        >
                          <Flex vertical gap={token.marginXS}>
                            <Flex wrap gap={token.marginXXS}>
                              {p.seedSource && <Tag>{t(`garden.${p.seedSource}`)}</Tag>}
                              <Tag>{p.origin}</Tag>
                              <Tag>{p.year}</Tag>
                              <Tag color={remaining > 0 ? "green" : "warning"}>
                                {t("garden.balance", { n: remaining })}
                              </Tag>
                            </Flex>
                            {seedLife(p.species) && (
                              <Typography.Text type="secondary">
                                {t("garden.referenceAge", {
                                  years: seedLife(p.species) ?? 0,
                                  age: new Date().getFullYear() - p.year,
                                })}{" "}
                                <Typography.Link href={planner} target="_blank" rel="noreferrer">
                                  {t("garden.source")}
                                </Typography.Link>
                              </Typography.Text>
                            )}
                            {!!p.tested && (
                              <Typography.Text>
                                {t("garden.viability", { n: Math.round((100 * (p.sprouted ?? 0)) / p.tested) })}{" "}
                                {p.testedOn && fmtDate(p.testedOn)}
                              </Typography.Text>
                            )}
                          </Flex>
                        </Card>
                      );
                    })
                  )}
                </Flex>
              ),
            },
            ...(["materials", "library"] as const).map((key) => ({
              key,
              label: t(`garden.${key}`),
              children: (
                <GardenLibrary
                  products={key === "materials"}
                  rows={rows}
                  manage={manage}
                  edit={(mode, id, prefill) => {
                    setSuggested(prefill);
                    setEditingId(id);
                    setEditor(mode);
                  }}
                />
              ),
            })),
            {
              key: "compare",
              label: t("garden.compare"),
              children: (
                <GardenReview rows={rows} author={(id) => members?.find((m) => m.id === id)?.name ?? id} />
              ),
            },
            {
              key: "guide",
              label: t("garden.settings"),
              children: (
                <CalendarGuide
                  windows={rows.filter((r) => r.kind === "window")}
                  edit={(id) => {
                    setEditingId(id);
                    setEditor("window");
                  }}
                  region={region}
                  manage={manage}
                  save={(region) => save({ kind: "settings", region })}
                />
              ),
            },
            ...(actor.role === "admin" && members?.some((m) => m.role === "kid")
              ? [
                  {
                    key: "helpers",
                    label: t("garden.helpers"),
                    children: (
                      <Flex vertical gap={token.margin}>
                        <SectionHeader icon={Users} color="purple" title={t("garden.helper")} />
                        <Callout tone="neutral">{t("garden.helperHint")}</Callout>
                        <Card>
                          <Flex vertical gap={token.margin}>
                            {members
                              .filter((m) => m.role === "kid")
                              .map((m) => {
                                const permission = rows.find((r) => r.id === "grant:" + m.id);
                                return (
                                  <Flex key={m.id} justify="space-between" align="center">
                                    <Typography.Text strong>{m.name}</Typography.Text>
                                    <Switch
                                      aria-label={m.name}
                                      checked={permission?.kind === "grant" && permission.enabled}
                                      onChange={(enabled) => run(() => setGardenHelper(actor, m.id, enabled))}
                                    />
                                  </Flex>
                                );
                              })}
                          </Flex>
                        </Card>
                      </Flex>
                    ),
                  },
                ]
              : []),
          ]}
        />

        {editor && (
          <RecordForm
            editor={editor}
            suggested={suggested}
            cameraFile={cameraFile}
            initial={rows.find((r) => r.id === editingId)}
            parent={editor === "lot" || bedEntry ? bed : lot}
            rows={rows}
            close={() => {
              setEditor(undefined);
              setEditingId(undefined);
              setSuggested(undefined);
              setCameraFile(undefined);
              setBedEntry(false);
            }}
            save={save}
          />
        )}

        {sowing && (
          <QuickSow
            rows={rows}
            placeId={sowing.placeId}
            close={() => setSowing(undefined)}
            save={async (input) => {
              await run(async () => {
                const created = await quickSow(actor, input);
                setTab("beds");
                setBed(created.bedId);
                setLot(created.lotId);
                setLimit(20);
                setSowing(undefined);
              });
            }}
          />
        )}

        <CropSheet crop={cropOpen} region={region} close={() => setCropOpen(undefined)} />

        {stagePrompt && (
          <Modal
            open
            title={
              stagePrompt.mode === "transplant"
                ? t("garden.recordTransplant")
                : t("garden.advanceStage")
            }
            okText={t("garden.save")}
            cancelText={t("garden.cancel")}
            onCancel={() => setStagePrompt(undefined)}
            onOk={() => {
              const current = stagePrompt;
              void run(async () => {
                if (current.mode === "transplant") {
                  await recordTransplant(actor, current.lotId, current.date);
                } else {
                  await advanceStage(actor, current.lotId, current.stage, current.date, {
                    markTransplant: current.markTransplant,
                  });
                }
                setStagePrompt(undefined);
              });
            }}
          >
            <Flex vertical gap={token.margin}>
              <div>
                <Typography.Text strong>{t("garden.stageDate")}</Typography.Text>
                <Input
                  type="date"
                  value={stagePrompt.date}
                  onChange={(e) => setStagePrompt({ ...stagePrompt, date: e.target.value })}
                />
              </div>
              {stagePrompt.mode === "stage" && lot && !lot.transplant && (
                <Checkbox
                  checked={stagePrompt.markTransplant}
                  onChange={(e) =>
                    setStagePrompt({ ...stagePrompt, markTransplant: e.target.checked })
                  }
                >
                  {t("garden.markTransplantOnAdvance")}
                </Checkbox>
              )}
            </Flex>
          </Modal>
        )}
      </Flex>
    </Reveal>
  );
}
