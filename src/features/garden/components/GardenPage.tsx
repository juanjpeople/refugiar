"use client";

import {
  App,
  Button,
  Card,
  Dropdown,
  Empty,
  Flex,
  Image,
  Popconfirm,
  Select,
  Spin,
  Switch,
  Tabs,
  Tag,
  Typography,
  theme,
} from "antd";
import { useRef, useState } from "react";
import dayjs from "dayjs";
import { useSearchParams } from "next/navigation";
import { GardenMap, PageHeader } from "@/components/ui";
import { Reveal } from "@/components/motion";
import { useI18n } from "@/i18n";
import { useCurrentUser, useMembersStore } from "@/lib/auth/session";
import { can } from "@/lib/auth/permissions";
import { getSyncLink } from "@/lib/sync/middleware";
import { getErrorMessage } from "@/lib/errors";
import { useEnsurePhoto, useObjectUrl, usePhotos } from "@/features/media/hooks";
import { useGarden } from "../hooks";
import { actions, harvestDate, stages, type GardenData } from "../domain";
import { addGardenRecord, advanceStage, removeCare, setGardenHelper } from "../service";
import { RecordForm, type Editor } from "./RecordForm";
import { neighbours, pairing, planner, seedLife } from "../reference";
import { GardenReview } from "./GardenReview";
import { GardenLibrary } from "./GardenLibrary";
import { CalendarGuide } from "./CalendarGuide";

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
    <Flex vertical align="start">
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
  const [bedId, setBed] = useState("");
  const [lotId, setLot] = useState("");
  const [suggested, setSuggested] = useState<string>();
  const [editingId, setEditingId] = useState<string>();
  const [bedEntry, setBedEntry] = useState(false);
  const [editor, setEditor] = useState<Editor>();
  const [limit, setLimit] = useState(20);
  const saving = useRef(false);
  const camera = useRef<HTMLInputElement>(null);
  const [cameraFile, setCameraFile] = useState<File>();
  function recordAction(key: Editor) {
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
  const history = rows
    .filter((r) => r.kind === "care")
    .filter((r) => r.parent === lot?.id || r.parent === bed?.id)
    .sort((a, b) => b.date.localeCompare(a.date) || b.createdAt - a.createdAt);
  const today = dayjs().format("YYYY-MM-DD");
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
  const grams = history.reduce((n, r) => n + (r.grams ?? 0), 0);
  const units = history.reduce((n, r) => n + (r.units ?? 0), 0);
  const fmtDate = (date: string) => new Date(date + "T12:00:00").toLocaleDateString(locale);
  async function run(fn: () => Promise<unknown>) {
    if (saving.current) return;
    saving.current = true;
    try {
      await fn();
      message.success(t("garden.saved"));
    } catch (error) {
      message.error(getErrorMessage(error, t));
    } finally {
      saving.current = false;
    }
  }
  const save = (data: GardenData, file?: File) =>
    run(async () => {
      const id = await addGardenRecord(actor, data, file, editingId);
      if (data.kind === "bed") setBed(id);
      if (data.kind === "lot") setLot(id);
      setEditor(undefined);
      setBedEntry(false);
      setEditingId(undefined);
      setSuggested(undefined);
      setCameraFile(undefined);
    });
  const selectLot = (id: string) => {
    setLot(id);
    setLimit(20);
  };
  const garden = (
    <Flex vertical gap={token.margin}>
      {manage && (
        <Button size="large" onClick={() => setEditor("bed")}>
          {t("garden.newBed")}
        </Button>
      )}
      {!bed ? (
        <Empty description={t("garden.empty")} />
      ) : (
        <>
          <Card title={t("garden.map")}>
            <Flex vertical gap={token.marginSM}>
              <GardenMap plots={beds} label={t("garden.map")} selected={bed.id} onSelect={setBed} />
              <Select
                aria-label={t("garden.bed")}
                value={bed.id}
                onChange={setBed}
                options={beds.map((b, i) => ({ value: b.id, label: `${i + 1} · ${b.name}` }))}
              />
              <Typography.Text>
                {t("garden.detail", { width: bed.width, length: bed.length, sun: bed.sun, soil: bed.soil })}
              </Typography.Text>
            </Flex>
          </Card>
          <Card
            title={bed.name}
            extra={
              manage && (
                <Button
                  onClick={() => {
                    setEditingId(bed.id);
                    setEditor("bed");
                  }}
                >
                  {t("garden.edit")}
                </Button>
              )
            }
          >
            <Flex vertical gap={token.marginSM}>
              {manage && <Button onClick={() => setEditor("lot")}>{t("garden.newLot")}</Button>}
              {manage && (
                <Dropdown
                  trigger={["click"]}
                  menu={{
                    items: actions
                      .filter((a) => a !== "pick" && a !== "taste")
                      .map((key) => ({ key, label: t(`garden.${key}`) })),
                    onClick: ({ key }) => {
                      if (key === "water")
                        void save({
                          kind: "care",
                          parent: bed.id,
                          action: "water",
                          date: dayjs().format("YYYY-MM-DD"),
                          note: "",
                        });
                      else {
                        setBedEntry(true);
                        recordAction(key as Editor);
                      }
                    },
                  }}
                >
                  <Button>{t("garden.bedRecord")}</Button>
                </Dropdown>
              )}
              {lots.length > 0 ? (
                <>
                  <GardenMap
                    bounds={bed}
                    label={t("garden.lots")}
                    plots={lots.filter((l) => l.stage !== "finished").map((l) => ({ ...l, name: l.species }))}
                    selected={lot?.id}
                    onSelect={selectLot}
                  />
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
                </>
              ) : (
                <Empty description={t("garden.emptyLot")} />
              )}
            </Flex>
          </Card>
        </>
      )}
      {lot && (
        <Card
          title={[lot.species, lot.variety].filter(Boolean).join(" · ")}
          extra={
            manage && (
              <Button
                onClick={() => {
                  setEditingId(lot.id);
                  setEditor("lot");
                }}
              >
                {t("garden.edit")}
              </Button>
            )
          }
        >
          <Flex vertical gap={token.marginSM}>
            <Flex wrap gap={token.marginXS}>
              <Tag>{t(`garden.${lot.group}`)}</Tag>
              <Tag>{t(`garden.${lot.stage}`)}</Tag>
              <Tag>{t("garden.area", { w: lot.width, h: lot.length })}</Tag>
            </Flex>
            <Typography.Text>
              {t("garden.expected", { date: fmtDate(harvestDate(lot.date, lot.days)) })}
            </Typography.Text>
            {lots
              .filter(
                (l) =>
                  l.id !== lot.id && l.stage !== "finished" && lot.stage !== "finished" && neighbours(lot, l),
              )
              .map((other) => {
                const match = pairing(lot.species, other.species);
                return (
                  <Typography.Text key={other.id}>
                    {other.species} · {t(match.label)}{" "}
                    {match.source && (
                      <Typography.Link href={match.source} target="_blank" rel="noreferrer">
                        {t("garden.source")}
                      </Typography.Link>
                    )}
                  </Typography.Text>
                );
              })}
            {rows
              .filter((r) => r.kind === "stageChange")
              .filter((r) => r.parent === lot.id)
              .sort((a, b) => a.createdAt - b.createdAt)
              .map((s) => (
                <Typography.Text type="secondary" key={s.id}>
                  {fmtDate(s.date)} · {t(`garden.${s.stage}`)}
                </Typography.Text>
              ))}
            {withheldUntil && withheldUntil > today && (
              <Tag color="warning">{t("garden.firstHarvest", { date: fmtDate(withheldUntil) })}</Tag>
            )}
            {lot.transplant && (
              <Typography.Text>
                {t("garden.transplant")} · {fmtDate(lot.transplant)}
              </Typography.Text>
            )}
            <Typography.Text>
              {t("garden.yield", {
                g: grams,
                u: units,
                rate: ((grams * 10000) / (lot.width * lot.length)).toLocaleString(locale, {
                  maximumFractionDigits: 1,
                }),
              })}
            </Typography.Text>
            {manage && (
              <Select
                aria-label={t("garden.stage")}
                value={lot.stage}
                options={stages.map((value, i) => ({
                  value,
                  label: t(`garden.${value}`),
                  disabled: i < stages.indexOf(lot.stage),
                }))}
                onChange={(stage) => run(() => advanceStage(actor, lot.id, stage))}
              />
            )}
            {(manage || helper) && (
              <Dropdown
                trigger={["click"]}
                menu={{
                  items: actions
                    .filter((key) => manage || key === "water" || key === "photo")
                    .map((key) => ({ key, label: t(`garden.${key}`) })),
                  onClick: ({ key }) =>
                    key === "water"
                      ? void save({
                          kind: "care",
                          parent: lot.id,
                          action: "water",
                          date: dayjs().format("YYYY-MM-DD"),
                          note: "",
                        })
                      : recordAction(key as Editor),
                }}
              >
                <Button type="primary" size="large">
                  {t("garden.record")}
                </Button>
              </Dropdown>
            )}
          </Flex>
        </Card>
      )}
      {history.slice(0, limit).map((entry) => (
        <Card
          key={entry.id}
          size="small"
          title={t(`garden.${entry.action}`)}
          extra={
            manage && (
              <Popconfirm
                title={t("garden.confirm")}
                onConfirm={() => run(() => removeCare(actor, entry.id))}
              >
                <Button type="text">{t("garden.remove")}</Button>
              </Popconfirm>
            )
          }
        >
          <Flex vertical gap={token.marginXS}>
            <Typography.Text type="secondary">
              {fmtDate(entry.date)} · {members?.find((m) => m.id === entry.createdBy)?.name}
            </Typography.Text>
            {entry.measurements?.map((m) => (
              <Typography.Text key={m.fieldId}>
                {m.name} · {m.value} {m.unit}
              </Typography.Text>
            ))}
            {entry.note && <Typography.Text>{entry.note}</Typography.Text>}
            {entry.action === "apply" && (
              <Typography.Text>
                {entry.product} · {entry.dose}{" "}
                {entry.unit && entry.basis && (
                  <>
                    ({entry.rate} {entry.unit} × {entry.basis} {entry.unit.split("/")[1]})
                  </>
                )}{" "}
                · {t("garden.firstHarvest", { date: fmtDate(harvestDate(entry.date, entry.waitDays ?? 0)) })}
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
      ))}
      {history.length > limit && <Button onClick={() => setLimit(limit + 20)}>{t("garden.next")}</Button>}
    </Flex>
  );
  return (
    <Reveal>
      <input
        hidden
        ref={camera}
        type="file"
        accept="image/*"
        capture="environment"
        onChange={(e) => setCameraFile(e.target.files?.[0])}
      />
      <PageHeader title={t("garden.title")} />
      <Tabs
        items={[
          { key: "beds", label: t("garden.beds"), children: garden },
          {
            key: "packets",
            label: t("garden.packets"),
            children: (
              <Flex vertical gap={token.margin}>
                {manage && <Button onClick={() => setEditor("packet")}>{t("garden.newPacket")}</Button>}
                {packets.map((p) => (
                  <Card
                    key={p.id}
                    extra={
                      manage && (
                        <Button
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
                    <p>
                      {p.seedSource && t(`garden.${p.seedSource}`)} · {p.origin} · {p.year}
                    </p>
                    <p>
                      {t("garden.balance", {
                        n:
                          p.count -
                          rows.reduce(
                            (n, r) => n + (r.kind === "lot" && r.packet === p.id ? (r.used ?? 0) : 0),
                            0,
                          ),
                      })}
                    </p>
                    {seedLife(p.species) && (
                      <p>
                        {t("garden.referenceAge", {
                          years: seedLife(p.species),
                          age: new Date().getFullYear() - p.year,
                        })}{" "}
                        <Typography.Link href={planner} target="_blank" rel="noreferrer">
                          {t("garden.source")}
                        </Typography.Link>
                      </p>
                    )}
                    {!!p.tested && (
                      <p>
                        {t("garden.viability", { n: Math.round((100 * (p.sprouted ?? 0)) / p.tested) })}{" "}
                        {p.testedOn && fmtDate(p.testedOn)}
                      </p>
                    )}
                  </Card>
                ))}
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
                edit={(mode, id, title) => {
                  setSuggested(title);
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
                region={rows.find((r) => r.kind === "settings")?.region}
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
                    <Card title={t("garden.helper")}>
                      <Flex vertical gap={token.margin}>
                        {members
                          .filter((m) => m.role === "kid")
                          .map((m) => {
                            const permission = rows.find((r) => r.id === "grant:" + m.id);
                            return (
                              <Flex key={m.id} justify="space-between">
                                {m.name}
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
    </Reveal>
  );
}
