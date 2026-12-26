"use client";

import { App, Button, Card, Checkbox, Flex, Input, Modal, Select, Spin, Switch, Tabs, Typography, theme } from "antd";
import dayjs from "dayjs";
import { Ellipsis, FlaskConical, ListChecks, Plus, Sprout, Users } from "lucide-react";
import { useSearchParams } from "next/navigation";
import { useRef, useState, type ReactNode } from "react";
import { Reveal } from "@/components/motion";
import { Callout, PageHeader, SectionHeader } from "@/components/ui";
import { useI18n } from "@/i18n";
import type { Locale } from "@/i18n/config";
import { can } from "@/lib/auth/permissions";
import { useCurrentUser, useMembersStore } from "@/lib/auth/session";
import { getErrorMessage, ValidationError } from "@/lib/errors";
import { type Crop } from "../crops";
import { regions, stages, type AreaType, type GardenRow, type Lot, type Routine, type Stage } from "../domain";
import { useGarden } from "../hooks";
import { addGardenRecord, changeStage, doRoutine, removeCare, setGardenHelper, snoozeRoutine, undoRoutine } from "../service";
import { CalendarGuide } from "./CalendarGuide";
import { CropSheet } from "./CropCard";
import { GardenDetail } from "./GardenDetail";
import { GardenLibrary } from "./GardenLibrary";
import { GardenReview } from "./GardenReview";
import { GardenToday } from "./GardenToday";
import { PlaceForm } from "./PlaceForm";
import { LogForm } from "./LogForm";
import { MoveForm, MovePlaceForm, PlantForm } from "./PlantForm";
import { PlantList } from "./PlantList";
import { RecordForm, type Editor } from "./RecordForm";
import { RoutineForm } from "./RoutineForm";
import { GardenContext, type GardenUI, type PlantPrefill } from "./shared";
import { SupplyForm } from "./SupplyForm";
import { SupplyList } from "./SupplyList";

type Tab = "today" | "more";
type MoreView = "plants" | "supplies" | "calendar" | "library" | "review";
type Dialog =
  | { kind: "plant"; id?: string; prefill?: PlantPrefill }
  | { kind: "place"; id?: string; prefill?: { within?: string; areaType?: AreaType } }
  | { kind: "routine"; parent: string; id?: string; preset?: Partial<Routine> }
  | { kind: "supply"; id?: string }
  | { kind: "record"; editor: Editor; parent: string; id?: string; prefill?: Record<string, unknown> }
  | { kind: "move"; lotId: string }
  | { kind: "movePlace"; placeId: string }
  | { kind: "log"; parent?: string }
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
  const [tab, setTab] = useState<Tab>("today");
  const [moreView, setMoreView] = useState<MoreView>("plants");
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
    movePlace: (placeId) => setDialog({ kind: "movePlace", placeId }),
    log: (parent) => setDialog({ kind: "log", parent }),
    stage: (lotId) => {
      const lot = rows.find((r): r is GardenRow<Lot> => r.kind === "lot" && r.id === lotId);
      if (!lot) return;
      const next = stages[stages.indexOf(lot.stage) + 1] ?? lot.stage;
      setDialog({ kind: "stage", lotId, stage: next, date: today, markTransplant: false });
    },
    water: async (parentId) => {
      const id = await run(
        () => addGardenRecord(actor, { kind: "care", parent: parentId, action: "water", date: today, note: "" }),
        true,
      );
      if (id) savedWithUndo(t("garden.wateredToday"), () => removeCare(actor, id));
    },
    done: async (routine) => {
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

  const addMenu = [
    { key: "plant", icon: <Sprout aria-hidden />, label: t("garden.addPlant") },
    { key: "place", icon: <Plus aria-hidden />, label: t("garden.addPlace") },
    { key: "supply", icon: <FlaskConical aria-hidden />, label: t("garden.addSupply") },
    { key: "packet", icon: <Sprout aria-hidden />, label: t("garden.newPacket") },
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
            description={t("garden.description")}
            extra={
              (manage || helper) && (
                <Button type="primary" size="large" icon={<Plus aria-hidden />} onClick={() => ui.log()}>
                  {t("garden.log.button")}
                </Button>
              )
            }
          />

          <Tabs
            activeKey={tab}
            onChange={(key) => setTab(key as Tab)}
            items={[
              {
                key: "today",
                label: <TabLabel icon={<ListChecks aria-hidden />} text={t("garden.tabToday")} />,
                children: (
                  <Flex vertical gap={token.marginLG}>
                    <GardenToday
                      openCalendar={() => {
                        setMoreView("calendar");
                        setTab("more");
                      }}
                      openSupplies={() => {
                        setMoreView("supplies");
                        setTab("more");
                      }}
                    />
                    <Flex vertical gap={token.marginSM}>
                      <SectionHeader icon={Sprout} color="green" title={t("garden.myPlants")} />
                      <PlantList simple />
                    </Flex>
                  </Flex>
                ),
              },
              {
                key: "more",
                label: <TabLabel icon={<Ellipsis aria-hidden />} text={t("garden.tabMore")} />,
                children: (
                  <Flex vertical gap={token.margin}>
                    <Select
                      aria-label={t("garden.tabMore")}
                      value={moreView}
                      onChange={(value) => setMoreView(value)}
                      options={[
                        { value: "plants", label: t("garden.morePlants") },
                        { value: "supplies", label: t("garden.tabSupplies") },
                        { value: "calendar", label: t("garden.guideCalendar") },
                        { value: "library", label: t("garden.guideLibrary") },
                        { value: "review", label: t("garden.guideReview") },
                      ]}
                    />
                    {manage && (
                      <Flex gap={token.marginXS} wrap>
                        {addMenu.map((item) => (
                          <Button
                            key={item.key}
                            icon={item.icon}
                            onClick={() => {
                              if (item.key === "plant") ui.addPlant();
                              else if (item.key === "place") ui.addPlace();
                              else if (item.key === "supply") ui.addSupply();
                              else record("packet", "");
                            }}
                          >
                            {item.label}
                          </Button>
                        ))}
                        {actor.role === "admin" && kids.length > 0 && (
                          <Button icon={<Users aria-hidden />} onClick={() => setDialog({ kind: "helpers" })}>
                            {t("garden.helpers")}
                          </Button>
                        )}
                      </Flex>
                    )}
                    {moreView === "plants" && <PlantList />}
                    {moreView === "supplies" && <SupplyList />}
                    {moreView === "calendar" && (
                      <CalendarGuide
                        windows={rows.filter((r) => r.kind === "window")}
                        edit={(id) => record("window", "", { id })}
                        region={region}
                        manage={manage}
                        save={(next) => void run(() => addGardenRecord(actor, { kind: "settings", region: next }))}
                        onSow={manage ? (c, continuous) => ui.addPlant({ species: c.name[lang], continuous }) : undefined}
                      />
                    )}
                    {moreView === "library" && (
                      <GardenLibrary
                        rows={rows}
                        manage={manage}
                        edit={(mode, id, prefill) => record(mode, "", { id, prefill })}
                      />
                    )}
                    {moreView === "review" && (
                      <GardenReview rows={rows} author={(id) => members?.find((m) => m.id === id)?.name ?? id} />
                    )}
                  </Flex>
                ),
              },
            ]}
          />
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
      {dialog?.kind === "movePlace" && find(dialog.placeId, "bed") && (
        <MovePlaceForm place={find(dialog.placeId, "bed")!} close={close} onSaved={close} />
      )}
      {dialog?.kind === "log" && <LogForm parent={dialog.parent} close={close} />}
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
