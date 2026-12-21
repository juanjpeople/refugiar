"use client";

import { App, Button, Card, Checkbox, Drawer, Dropdown, Flex, Input, Modal, Segmented, Select, Spin, Switch, Tabs, Typography, theme } from "antd";
import dayjs from "dayjs";
import { BookOpen, CalendarDays, Ellipsis, Fence, FlaskConical, ListChecks, Plus, Scale, Sprout, Users } from "lucide-react";
import { useSearchParams } from "next/navigation";
import { useRef, useState, type ReactNode } from "react";
import { Reveal } from "@/components/motion";
import { Callout, PageHeader } from "@/components/ui";
import { useI18n } from "@/i18n";
import type { Locale } from "@/i18n/config";
import { can } from "@/lib/auth/permissions";
import { useCurrentUser, useMembersStore } from "@/lib/auth/session";
import { getErrorMessage, ValidationError } from "@/lib/errors";
import { type Crop } from "../crops";
import { regions, stages, type AreaType, type GardenRow, type Lot, type Routine, type Stage } from "../domain";
import { useGarden } from "../hooks";
import { addGardenRecord, changeStage, doRoutine, recordGroup, undoGroup, setGardenHelper, snoozeRoutine, undoRoutine } from "../service";
import { CalendarGuide } from "./CalendarGuide";
import { CropSheet } from "./CropCard";
import { GardenDetail } from "./GardenDetail";
import { GardenLibrary } from "./GardenLibrary";
import { GardenReview } from "./GardenReview";
import { GardenSummary, GardenToday } from "./GardenToday";
import { PlaceForm } from "./PlaceForm";
import { MoveForm, PlantForm } from "./PlantForm";
import { PlantList } from "./PlantList";
import { RecordForm, type Editor } from "./RecordForm";
import { RoutineForm } from "./RoutineForm";
import { GardenActivity } from "./GardenActivity";
import { GardenContext, targetName, type GardenUI, type PlantPrefill } from "./shared";
import { SupplyForm } from "./SupplyForm";
import { SupplyList } from "./SupplyList";

type Tab = "today" | "spaces" | "plants";
type GuideView = "calendar" | "library" | "review";
type Dialog =
  | { kind: "plant"; id?: string; prefill?: PlantPrefill }
  | { kind: "place"; id?: string; prefill?: { within?: string; areaType?: AreaType } }
  | { kind: "routine"; parent: string; id?: string; preset?: Partial<Routine> }
  | { kind: "supply"; id?: string }
  | { kind: "activity"; selected: string[]; start?: "water" }
  | { kind: "record"; group?: string[]; editor: Editor; parent: string; id?: string; prefill?: Record<string, unknown> }
  | { kind: "move"; lotId: string }
  | { kind: "stage"; lotId: string; stage: Stage; date: string; markTransplant: boolean }
  | { kind: "helpers" };

export function GardenPage() {
  const id = useSearchParams()?.get("id") ?? "";
  const actor = useCurrentUser();
  return actor && <GardenDashboard key={actor.id + "|" + id} initialId={id} />;
}

function GardenDashboard({ initialId }: { initialId: string }) {
  const { t, locale } = useI18n();
  const lang = locale as Locale;
  const { token } = theme.useToken();
  const { message } = App.useApp();
  const actor = useCurrentUser();
  const members = useMembersStore((s) => s.members);
  const rows = useGarden();
  const storageKey = "garden.view." + actor?.id;
  const [tab, setTab] = useState<Tab>(() => {
    try {
      const saved = localStorage.getItem(storageKey);
      if (saved === "plants" || saved === "spaces") return saved;
    } catch { /* Sin almacenamiento local, la vista dura hasta salir. */ }
    return "today";
  });
  const [panel, setPanel] = useState<"guide" | "supplies" | "summary">();
  const offered = useRef(new Set<string>());
  const [guideView, setGuideView] = useState<GuideView>("calendar");
  const [detail, setDetail] = useState<string | undefined>(initialId || undefined);
  const [dialog, setDialog] = useState<Dialog>();
  const [cameraFile, setCameraFile] = useState<File>();
  const [crop, setCrop] = useState<Crop>();
  const saving = useRef(false);
  const camera = useRef<HTMLInputElement>(null);

  if (!actor || !rows) return <Spin />;

  const manage = can(actor, "garden.manage");
  const grant = rows.find((row) => row.kind === "grant" && row.id === "grant:" + actor.id);
  const helper = actor.role === "kid" && grant?.kind === "grant" && grant.enabled;
  const settings = rows.find((r) => r.kind === "settings");
  const region = (settings?.kind === "settings" && settings.region) || regions[0];
  const kids = members?.filter((m) => m.role === "kid") ?? [];
  const today = dayjs().format("YYYY-MM-DD");
  const close = () => {
    setDialog(undefined);
    setCameraFile(undefined);
  };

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

  /** Aviso de guardado con "Deshacer" para lo que se anota en un toque. */
  function savedWithUndo(text: string, undo?: () => Promise<unknown>) {
    message.open({
      type: "success",
      duration: 5,
      content: (
        <Flex align="center" gap={token.marginXS}>
          <span>{text}</span>
          {undo && manage && (
            <Button
              size="small"
              type="link"
              onClick={() => {
                void run(undo, true).then((ok) => {
                  if (ok !== undefined) message.info(t("garden.undoneEntry"));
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

  function record(editor: Editor, parent: string, options?: { id?: string; prefill?: Record<string, unknown> }) {
    setCameraFile(undefined);
    setDialog({ kind: "record", editor, parent, ...options });
    if (editor === "photo" && !options?.id && camera.current) {
      camera.current.value = "";
      camera.current.click();
    }
  }

  function groupSaved(ids: string[], parents: string[], water: boolean) {
    close();
    const parent = parents[0];
    const undo = () => undoGroup(actor, ids);
    const text = water ? t("garden.wateredToday") : t("garden.groupSaved", { n: ids.length });
    if (!water || !manage || parents.length !== 1 || offered.current.has(parent) ||
        rows?.some((r) => r.kind === "routine" && r.parent === parent && r.task === "water")) {
      savedWithUndo(text, undo);
      return;
    }
    offered.current.add(parent);
    const key = ids[0];
    const dismiss = () => message.destroy(key);
    message.open({
      key, type: "success", duration: 10,
      content: (
        <Flex vertical gap={token.marginXS}>
          <span>{text} {t("garden.waterPrompt", { name: targetName(rows ?? [], parent) })}</span>
          <Flex wrap gap={token.marginXS} justify="center">
            <Button onClick={() => {
              dismiss();
              void run(() => addGardenRecord(actor, { kind: "routine", parent, task: "water", every: 3 }));
            }}>{t("garden.every", { count: 3 })}</Button>
            <Button onClick={() => { dismiss(); ui.addRoutine(parent, { task: "water", every: 3 }); }}>
              {t("garden.customReminder")}
            </Button>
            <Button type="text" onClick={dismiss}>{t("garden.laterReminder")}</Button>
            <Button type="link" onClick={() => {
              dismiss();
              void run(undo, true).then((ok) => { if (ok) message.info(t("garden.undoneEntry")); });
            }}>{t("garden.undo")}</Button>
          </Flex>
        </Flex>
      ),
    });
  }

  async function water(parents: string[]) {
    const ids = await run(() => recordGroup(actor, parents, {
      kind: "care", action: "water", date: dayjs().format("YYYY-MM-DD"), note: "",
    }), true);
    if (ids) groupSaved(ids, parents, true);
  }

  const ui: GardenUI = {
    rows,
    region,
    manage,
    helper,
    openDetail: (id) => setDetail(id),
    addPlant: (prefill) => setDialog({ kind: "plant", prefill }),
    editPlant: (id) => setDialog({ kind: "plant", id }),
    addPlace: (prefill) => setDialog({ kind: "place", prefill }),
    editPlace: (id) => setDialog({ kind: "place", id }),
    addRoutine: (parent, preset) => setDialog({ kind: "routine", parent, preset }),
    editRoutine: (id) => {
      const routine = rows.find((r) => r.id === id);
      if (routine?.kind === "routine") setDialog({ kind: "routine", parent: routine.parent, id });
    },
    record,
    move: (lotId) => setDialog({ kind: "move", lotId }),
    stage: (lotId) => {
      const lot = rows.find((r): r is GardenRow<Lot> => r.kind === "lot" && r.id === lotId);
      if (!lot) return;
      const next = stages[stages.indexOf(lot.stage) + 1] ?? lot.stage;
      setDialog({ kind: "stage", lotId, stage: next, date: today, markTransplant: false });
    },
    activity: (selected = [], start) => setDialog({ kind: "activity", selected, start }),
    water: (parent) => void water([parent]),
    done: async (routine) => {
      if (routine.task === "water") return water([routine.parent]);
      if (saving.current) return;
      saving.current = true;
      try {
        const result = await doRoutine(actor, routine.id);
        savedWithUndo(t("garden.routineDone"), () => undoRoutine(actor, result));
      } catch (error) {
        // Sin insumo o sin cantidad por vez: se anota la aplicación a mano.
        if (error instanceof ValidationError && error.key === "garden.routineNeedsProduct")
          setDialog({ kind: "record", editor: "apply", parent: routine.parent, prefill: { productId: routine.productId } });
        else message.error(getErrorMessage(error, t));
      } finally {
        saving.current = false;
      }
    },
    snooze: async (routine, days) => {
      const until = dayjs().add(days, "day").format("YYYY-MM-DD");
      const ok = await run(() => snoozeRoutine(actor, routine.id, until), true);
      if (ok) message.info(t("garden.snoozed", { count: days }));
    },
    addSupply: (id) => setDialog({ kind: "supply", id }),
    openCrop: setCrop,
    run,
  };

  const find = <K extends GardenRow["kind"]>(id: string | undefined, kind: K) =>
    rows.find((r): r is Extract<GardenRow, { kind: K }> => r.id === id && r.kind === kind);

  const hasPlaces = rows.some((r) => r.kind === "bed");
  const menu = [
    { key: "supplies", icon: <FlaskConical />, label: t("garden.tabSupplies") },
    { key: "calendar", icon: <CalendarDays />, label: t("garden.guideCalendar") },
    { key: "library", icon: <BookOpen />, label: t("garden.guideLibrary") },
    { key: "review", icon: <Scale />, label: t("garden.guideReview") },
    { key: "summary", icon: <ListChecks />, label: t("garden.summaryGarden") },
    ...(actor.role === "admin" && kids.length ? [{ key: "helpers", icon: <Users />, label: t("garden.helpers") }] : []),
  ];

  return (
    <GardenContext.Provider value={ui}>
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
            extra={
              <Flex gap={token.marginXS} wrap>
                {(manage || (helper && hasPlaces)) && (
                  <Button type="primary" icon={<Plus />} onClick={() => ui.activity()}>
                    {t(hasPlaces ? "garden.logActivity" : "garden.add")}
                  </Button>
                )}
                <Dropdown trigger={["click"]} menu={{ items: menu, onClick: ({ key }) => {
                  if (key === "helpers") setDialog({ kind: "helpers" });
                  else if (key === "supplies" || key === "summary") setPanel(key);
                  else { setGuideView(key as GuideView); setPanel("guide"); }
                } }}>
                  <Button icon={<Ellipsis />} aria-label={t("garden.toolsMenu")} />
                </Dropdown>
              </Flex>
            }
          />

          <Tabs
            activeKey={tab}
            onChange={(key) => {
              setTab(key as Tab);
              try { localStorage.setItem(storageKey, key); } catch { /* Vista en memoria. */ }
            }}
            tabBarGutter={token.marginSM}
            items={[
              {
                key: "today",
                label: <TabLabel icon={<ListChecks aria-hidden />} text={t("garden.tabToday")} />,
                children: <GardenToday openCalendar={() => { setGuideView("calendar"); setPanel("guide"); }} openSupplies={() => setPanel("supplies")} />,
              },
              {
                key: "spaces",
                label: <TabLabel icon={<Fence aria-hidden />} text={t("garden.tabSpaces")} />,
                children: <PlantList spaces />,
              },
              {
                key: "plants",
                label: <TabLabel icon={<Sprout aria-hidden />} text={t("garden.tabPlants")} />,
                children: <PlantList />,
              },
            ]}
          />
          <Drawer
            open={!!panel}
            onClose={() => setPanel(undefined)}
            size="large"
            title={t(panel === "supplies" ? "garden.tabSupplies" : panel === "summary" ? "garden.summaryGarden" : "garden.tabGuide")}
          >
            {panel === "supplies" && <SupplyList />}
            {panel === "summary" && <GardenSummary />}
            {panel === "guide" && (
              <Flex vertical gap={token.margin}>
                <Segmented
                  block
                  value={guideView}
                  onChange={(value) => setGuideView(value as GuideView)}
                  options={[
                    { value: "calendar", icon: <CalendarDays aria-hidden />, label: t("garden.guideCalendar") },
                    { value: "library", icon: <BookOpen aria-hidden />, label: t("garden.guideLibrary") },
                    { value: "review", icon: <Scale aria-hidden />, label: t("garden.guideReview") },
                  ]}
                />
                {guideView === "calendar" && (
                  <CalendarGuide
                    windows={rows.filter((r) => r.kind === "window")}
                    edit={(id) => record("window", "", { id })}
                    region={region}
                    manage={manage}
                    save={(next) => void run(() => addGardenRecord(actor, { kind: "settings", region: next }))}
                    onSow={manage ? (c, continuous) => ui.addPlant({ species: c.name[lang], continuous }) : undefined}
                  />
                )}
                {guideView === "library" && (
                  <GardenLibrary
                    rows={rows}
                    manage={manage}
                    edit={(mode, id, prefill) => record(mode, "", { id, prefill })}
                  />
                )}
                {guideView === "review" && (
                  <GardenReview rows={rows} author={(id) => members?.find((m) => m.id === id)?.name ?? id} />
                )}
              </Flex>
            )}
          </Drawer>
        </Flex>
      </Reveal>

      <GardenDetail id={detail} onClose={() => setDetail(undefined)} />

      <CropSheet
        crop={crop}
        region={region}
        close={() => setCrop(undefined)}
        onSow={
          manage
            ? (c, continuous) => {
                setCrop(undefined);
                ui.addPlant({ species: c.name[lang], continuous });
              }
            : undefined
        }
      />

      {dialog?.kind === "activity" && (
        <GardenActivity selected={dialog.selected} start={dialog.start} close={close} saveWater={water}
          editGroup={(editor, group) => setDialog({ kind: "record", editor, group, parent: group[0] })} />
      )}
      {dialog?.kind === "plant" && (
        <PlantForm
          initial={find(dialog.id, "lot")}
          prefill={dialog.prefill}
          close={close}
          onSaved={(lotId) => {
            close();
            if (!dialog.id) setDetail(lotId);
          }}
        />
      )}
      {dialog?.kind === "place" && (
        <PlaceForm
          initial={find(dialog.id, "bed")}
          prefill={dialog.prefill}
          close={close}
          onSaved={(id) => {
            close();
            if (!dialog.id) setDetail(id);
          }}
        />
      )}
      {dialog?.kind === "routine" && (
        <RoutineForm
          parent={dialog.parent}
          initial={find(dialog.id, "routine")}
          preset={dialog.preset}
          close={close}
          onSaved={close}
        />
      )}
      {dialog?.kind === "supply" && (
        <SupplyForm initial={find(dialog.id, "product")} close={close} onSaved={close} />
      )}
      {dialog?.kind === "record" && (
        <RecordForm
          editor={dialog.editor}
          parentId={dialog.parent}
          group={dialog.group}
          onGroup={(ids) => groupSaved(ids, dialog.group ?? [], dialog.editor === "water")}
          initial={dialog.id ? rows.find((r) => r.id === dialog.id) : undefined}
          suggested={dialog.prefill}
          cameraFile={cameraFile}
          close={close}
          onSaved={close}
        />
      )}
      {dialog?.kind === "move" && find(dialog.lotId, "lot") && (
        <MoveForm
          lot={find(dialog.lotId, "lot")!}
          close={close}
          onSaved={(lotId) => {
            close();
            setDetail(lotId);
          }}
        />
      )}
      {dialog?.kind === "stage" && (
        <Modal
          open
          title={t("garden.advanceStage")}
          okText={t("garden.save")}
          cancelText={t("garden.cancel")}
          onCancel={close}
          onOk={() => {
            const current = dialog;
            void run(() => changeStage(actor, current.lotId, current.stage, current.date, { markTransplant: current.markTransplant })).then(
              (ok) => ok !== undefined && close(),
            );
          }}
        >
          <Flex vertical gap={token.margin}>
            <Flex vertical gap={token.marginXXS}>
              <Typography.Text strong>{t("garden.stage")}</Typography.Text>
              <Select
                aria-label={t("garden.stage")}
                value={dialog.stage}
                onChange={(stage) => setDialog({ ...dialog, stage })}
                options={stages
                  .filter((s) => s !== find(dialog.lotId, "lot")?.stage)
                  .map((s) => ({ value: s, label: t(`garden.${s}`) }))}
              />
            </Flex>
            <Flex vertical gap={token.marginXXS}>
              <Typography.Text strong>{t("garden.stageDate")}</Typography.Text>
              <Input type="date" value={dialog.date} onChange={(e) => setDialog({ ...dialog, date: e.target.value })} />
            </Flex>
            {!find(dialog.lotId, "lot")?.transplant && dialog.stage !== "finished" && (
              <Checkbox checked={dialog.markTransplant} onChange={(e) => setDialog({ ...dialog, markTransplant: e.target.checked })}>
                {t("garden.markTransplantOnAdvance")}
              </Checkbox>
            )}
          </Flex>
        </Modal>
      )}
      {dialog?.kind === "helpers" && (
        <Modal open title={t("garden.helper")} footer={null} onCancel={close}>
          <Flex vertical gap={token.margin}>
            <Callout tone="neutral">{t("garden.helperHint")}</Callout>
            <Card>
              <Flex vertical gap={token.margin}>
                {kids.map((m) => {
                  const permission = rows.find((r) => r.id === "grant:" + m.id);
                  return (
                    <Flex key={m.id} justify="space-between" align="center">
                      <Typography.Text strong>{m.name}</Typography.Text>
                      <Switch
                        aria-label={m.name}
                        checked={permission?.kind === "grant" && permission.enabled}
                        onChange={(enabled) => void run(() => setGardenHelper(actor, m.id, enabled))}
                      />
                    </Flex>
                  );
                })}
              </Flex>
            </Card>
          </Flex>
        </Modal>
      )}
    </GardenContext.Provider>
  );
}

function TabLabel({ icon, text }: { icon: ReactNode; text: string }) {
  const { token } = theme.useToken();
  return (
    <Flex align="center" gap={token.marginXS}>
      {icon}
      {text}
    </Flex>
  );
}
