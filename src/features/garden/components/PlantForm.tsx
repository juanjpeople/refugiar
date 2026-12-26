"use client";

import { AutoComplete, Button, Collapse, Flex, Form, Input, InputNumber, Modal, Segmented, Select, Switch, Typography, theme } from "antd";
import dayjs from "dayjs";
import { Repeat } from "lucide-react";
import { useState } from "react";
import { Callout } from "@/components/ui";
import { useI18n } from "@/i18n";
import type { Locale } from "@/i18n/config";
import { useCurrentUser } from "@/lib/auth/session";
import { crops, cropWindows, findCrop, sowingMonths, successionDays } from "../crops";
import { areaTypes, groups, lifecycles, propagations, rowData, type AreaType, type Bed, type GardenRow, type Lifecycle, type Lot, type Propagation } from "../domain";
import { addGardenRecord, addPlace, addPlant, movePlace, movePlant, type PlaceDraft } from "../service";
import { MonthsInput, packetLeft, PLACE_META, placeOptions, placePath, plantName, useGardenUI, type PlantPrefill } from "./shared";

const NEW_PLACE = "__new";
/** Cómo empezó, en el orden en que más se usa. */
const STARTS: Propagation[] = ["directSeed", "nurserySeed", "plug", "grown", "cutting", "division", "bulb", "sod"];

function plain(value: string) {
  return value.trim().toLocaleLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "");
}

function useDateField() {
  const { t } = useI18n();
  return [
    { value: dayjs().format("YYYY-MM-DD"), label: t("garden.quick.today") },
    { value: dayjs().subtract(1, "day").format("YYYY-MM-DD"), label: t("garden.quick.yesterday") },
  ];
}

/** Fecha con atajos de Hoy y Ayer. */
function DateField({ name, label }: { name: string; label: string }) {
  const { token } = theme.useToken();
  const form = Form.useFormInstance();
  const value: string | undefined = Form.useWatch(name, form);
  const quick = useDateField();
  return (
    <Form.Item label={label} required>
      <Flex gap={token.marginXS} wrap align="center">
        <Form.Item name={name} noStyle rules={[{ required: true }]}>
          <Input type="date" style={{ width: "auto" }} max={dayjs().add(1, "year").format("YYYY-MM-DD")} />
        </Form.Item>
        {quick.map((d) => (
          <Button key={d.value} size="small" type={value === d.value ? "primary" : "default"} onClick={() => form.setFieldValue(name, d.value)}>
            {d.label}
          </Button>
        ))}
      </Flex>
    </Form.Item>
  );
}

/** Dónde: un lugar existente o uno nuevo (tipo, nombre y si está adentro de otro). */
function PlaceField({ name, label, exclude }: { name: string; label: string; exclude?: string }) {
  const { t } = useI18n();
  const ui = useGardenUI();
  const form = Form.useFormInstance();
  const value: string | undefined = Form.useWatch(name, form);
  const newType: AreaType = Form.useWatch("newType", form) ?? "pot";
  return (
    <>
      <Form.Item name={name} label={label} rules={[{ required: true, message: t("garden.placeMissing") }]}>
        <Select
          showSearch
          optionFilterProp="label"
          options={[
            ...placeOptions(ui.rows).filter((o) => o.value !== exclude),
            { value: NEW_PLACE, label: t("garden.quick.newPlace") },
          ]}
        />
      </Form.Item>
      {value === NEW_PLACE && (
        <>
          <Form.Item name="newType" label={t("garden.placeType")}>
            <Select
              options={areaTypes.map((type) => ({ value: type, label: t(PLACE_META[type].label) }))}
            />
          </Form.Item>
          <Form.Item name="newName" label={t("garden.quick.placeName")} rules={[{ required: true, whitespace: true, message: t("garden.placeNameMissing") }]}>
            <Input maxLength={240} placeholder={t(`garden.placeNamePlaceholder.${newType}`)} />
          </Form.Item>
          <Form.Item name="newWithin" label={t("garden.placeWithin")}>
            <Select allowClear placeholder={t("garden.placeWithinNone")} options={placeOptions(ui.rows)} />
          </Form.Item>
        </>
      )}
    </>
  );
}

function placeTarget(
  values: { newName?: string; newType?: AreaType; newWithin?: string },
  place: string,
): { placeId?: string; newPlace?: PlaceDraft } {
  return place === NEW_PLACE
    ? { newPlace: { name: String(values.newName ?? "").trim(), areaType: values.newType ?? "pot", within: values.newWithin } }
    : { placeId: place };
}

/**
 * Anotar o corregir una planta: qué, cuándo, dónde y cómo empezó. Una siembra de temporada puede
 * quedar como siembra continua (otra tanda cada tantos días en los meses de la guía).
 */
export function PlantForm({
  initial,
  prefill,
  close,
  onSaved,
}: {
  initial?: GardenRow<Lot>;
  prefill?: PlantPrefill;
  close: () => void;
  onSaved: (lotId: string) => void;
}) {
  const { t, locale } = useI18n();
  const { token } = theme.useToken();
  const lang = locale as Locale;
  const ui = useGardenUI();
  const actor = useCurrentUser();
  const [form] = Form.useForm();
  const [busy, setBusy] = useState(false);
  const prefillCrop = prefill?.species ? findCrop(prefill.species) : undefined;
  const species: string = Form.useWatch("species", form) ?? "";
  const lifecycle: Lifecycle = Form.useWatch("lifecycle", form) ?? "seasonal";
  const date: string = Form.useWatch("date", form) ?? dayjs().format("YYYY-MM-DD");
  const place: string | undefined = Form.useWatch("place", form);
  const packet: string | undefined = Form.useWatch("packet", form);
  const continuous: boolean = Form.useWatch("continuous", form) ?? false;
  const crop = findCrop(species);
  const month = Number(date.slice(5, 7));
  const inWindow =
    !crop || crop.perennial || Object.values(cropWindows(crop, ui.region).windows).some((months) => months?.includes(month));
  const guideMonths = crop ? sowingMonths(crop, ui.region) : [];
  const packets = ui.rows.filter((r) => r.kind === "packet");
  const query = plain(species);
  const options = crops
    .filter((c) => !query || [c.name.es, c.name.en, ...c.aliases].some((n) => plain(n).includes(query)))
    .map((c) => ({ value: c.name[lang], label: c.name[lang] }))
    .sort((a, b) => a.label.localeCompare(b.label, locale))
    .slice(0, 12);
  // Misma familia en el mismo lugar en el último año: aviso de rotación.
  const sameFamily =
    crop && crop.family !== "other" && place && place !== NEW_PLACE
      ? [
          ...new Set(
            ui.rows
              .filter((r): r is GardenRow<Lot> => r.kind === "lot" && r.parent === place && r.id !== initial?.id)
              .filter((l) => l.date <= date && dayjs(date).diff(dayjs(l.date), "day") <= 365)
              .filter((l) => findCrop(l.species)?.family === crop.family && findCrop(l.species)?.id !== crop.id)
              .map((l) => l.species),
          ),
        ]
      : [];
  const initialPlace =
    initial?.parent ??
    prefill?.placeId ??
    (ui.rows.filter((r) => r.kind === "lot").sort((a, b) => b.createdAt - a.createdAt)[0] as GardenRow<Lot> | undefined)?.parent ??
    (ui.rows.some((r) => r.kind === "bed") ? undefined : NEW_PLACE);

  function pickSpecies(value: string) {
    const found = findCrop(value);
    if (!found) return;
    const every = successionDays(found);
    form.setFieldsValue({
      group: found.group,
      days: found.perennial ? undefined : found.days,
      ...(initial ? {} : { lifecycle: found.perennial ? "perennial" : "seasonal", propagation: found.perennial ? "plug" : found.propagation }),
      ...(every && !initial ? { every, months: sowingMonths(found, ui.region) } : {}),
    });
  }

  const initialEvery = prefillCrop ? successionDays(prefillCrop) : undefined;

  return (
    <Modal
      open
      title={t(initial ? "garden.plantEdit" : "garden.plantNew")}
      okText={t("garden.save")}
      cancelText={t("garden.cancel")}
      confirmLoading={busy}
      onCancel={() => !busy && close()}
      onOk={() => form.submit()}
    >
      <Form
        form={form}
        layout="vertical"
        initialValues={
          initial
            ? {
                species: initial.species,
                variety: initial.variety,
                date: initial.date,
                place: initial.parent,
                lifecycle: initial.lifecycle ?? "seasonal",
                propagation: initial.propagation,
                plantCount: initial.plantCount,
                days: initial.days || undefined,
                group: initial.group,
                transplant: initial.transplant,
                notes: initial.notes,
              }
            : {
                species: prefill?.species,
                date: dayjs().format("YYYY-MM-DD"),
                place: initialPlace,
                newType: "pot",
                lifecycle: prefill?.lifecycle ?? (prefillCrop?.perennial ? "perennial" : "seasonal"),
                propagation: prefillCrop ? (prefillCrop.perennial ? "plug" : prefillCrop.propagation) : "directSeed",
                group: prefillCrop?.group ?? "leaf",
                days: prefillCrop?.perennial ? undefined : prefillCrop?.days,
                continuous: prefill?.continuous ?? false,
                every: initialEvery ?? 15,
                months: prefillCrop ? sowingMonths(prefillCrop, ui.region) : [],
                packet: prefill?.packet,
                variety: prefill?.packet ? (ui.rows.find((r) => r.id === prefill.packet) as { variety?: string } | undefined)?.variety : undefined,
                used: 1,
              }
        }
        onFinish={async (values) => {
          if (busy) return;
          setBusy(true);
          const perennial = values.lifecycle === "perennial";
          const days = perennial ? 0 : Number(values.days) || findCrop(values.species)?.days || 60;
          let lotId: string | undefined;
          if (initial) {
            const rest = rowData(initial);
            lotId = await ui.run(async () => {
              const target = placeTarget(values, values.place);
              const placeId = target.placeId ?? (await addPlace(actor, target.newPlace!));
              return addGardenRecord(
                actor,
                {
                  ...rest,
                  parent: placeId,
                  species: String(values.species).trim(),
                  variety: String(values.variety ?? "").trim(),
                  date: values.date,
                  lifecycle: values.lifecycle,
                  days,
                  group: values.group ?? initial.group,
                  ...(values.propagation ? { propagation: values.propagation } : { propagation: undefined }),
                  plantCount: values.plantCount || undefined,
                  transplant: values.transplant || undefined,
                  notes: values.notes?.trim() || undefined,
                },
                undefined,
                initial.id,
              );
            });
          } else {
            const result = await ui.run(() =>
              addPlant(actor, {
                species: String(values.species).trim(),
                variety: values.variety,
                date: values.date,
                ...placeTarget(values, values.place),
                lifecycle: values.lifecycle,
                propagation: values.propagation,
                plantCount: values.plantCount || undefined,
                group: values.group,
                days,
                notes: values.notes,
                ...(values.packet ? { packet: values.packet, used: Number(values.used) || 1 } : {}),
                ...(values.continuous && !perennial
                  ? { succession: { every: Number(values.every) || 15, months: values.months } }
                  : {}),
              }),
            );
            lotId = result?.lotId;
          }
          setBusy(false);
          if (lotId) onSaved(lotId);
        }}
      >
        <Form.Item
          name="species"
          label={t("garden.plantWhat")}
          rules={[{ required: true, whitespace: true, message: t("garden.quick.whatMissing") }]}
        >
          <AutoComplete
            options={options}
            onSelect={pickSpecies}
            onBlur={() => pickSpecies(form.getFieldValue("species") ?? "")}
            placeholder={t("garden.plantWhatPlaceholder")}
            autoFocus={!initial && !prefill?.species}
          />
        </Form.Item>
        <DateField name="date" label={t(lifecycle === "perennial" ? "garden.plantWhen" : "garden.quick.when")} />
        {crop && !inWindow && (
          <div style={{ marginBottom: token.margin }}>
            <Callout tone="neutral">
              {t("garden.outOfWindow", {
                month: new Date(2020, month - 1, 1).toLocaleString(locale, { month: "long" }),
                crop: crop.name[lang],
                region: ui.region,
              })}
            </Callout>
          </div>
        )}
        <PlaceField name="place" label={t("garden.quick.where")} />
        {crop && sameFamily.length > 0 && (
          <div style={{ marginBottom: token.margin }}>
            <Callout tone="warning" title={t("garden.rotationTitle")}>
              {t("garden.rotationWarning", {
                crops: sameFamily.join(", "),
                family: t(`garden.families.${crop.family}`),
                crop: crop.name[lang],
              })}
            </Callout>
          </div>
        )}
        <Collapse
          size="small"
          defaultActiveKey={prefill?.packet || prefill?.continuous ? ["more"] : []}
          items={[
            {
              key: "more",
              label: t("garden.quick.more"),
              forceRender: true,
              children: (
                <>
        <Form.Item name="lifecycle" label={t("garden.lifecycleLabel")} extra={t(`garden.lifecycleHint.${lifecycle}`)}>
          <Segmented block options={lifecycles.map((value) => ({ value, label: t(`garden.lifecycle.${value}`) }))} />
        </Form.Item>
        <Form.Item name="propagation" label={t("garden.startLabel")}>
          <Select options={STARTS.filter((p) => propagations.includes(p)).map((value) => ({ value, label: t(`garden.start.${value}`) }))} />
        </Form.Item>
        <Form.Item name="plantCount" label={t("garden.plantCount")} extra={t("garden.plantCountHint")}>
          <InputNumber style={{ width: "100%" }} min={1} max={100000} precision={0} />
        </Form.Item>
        {!initial && lifecycle === "seasonal" && (
          <div
            style={{
              marginBottom: token.margin,
              padding: token.paddingSM,
              borderRadius: token.borderRadiusLG,
              border: `${token.lineWidth}px solid ${continuous ? token.colorPrimaryBorder : token.colorBorderSecondary}`,
              background: continuous ? token.colorPrimaryBg : undefined,
              transition: "background 0.3s, border-color 0.3s",
            }}
          >
            <Flex align="center" justify="space-between" gap={token.marginSM}>
              <Flex align="center" gap={token.marginXS}>
                <Repeat aria-hidden />
                <Typography.Text strong>{t("garden.continuous")}</Typography.Text>
              </Flex>
              <Form.Item name="continuous" valuePropName="checked" noStyle>
                <Switch aria-label={t("garden.continuous")} />
              </Form.Item>
            </Flex>
            <Typography.Paragraph type="secondary" style={{ margin: `${token.marginXXS}px 0 0` }}>
              {t("garden.continuousHint")}
            </Typography.Paragraph>
            {continuous && (
              <div style={{ marginTop: token.marginSM }}>
                <Form.Item name="every" label={t("garden.continuousEvery")} rules={[{ required: true }]}>
                  <InputNumber style={{ width: "100%" }} min={1} max={365} precision={0} suffix={t("garden.daysUnit")} />
                </Form.Item>
                <Form.Item name="months" label={t("garden.months")} extra={t("garden.monthsHint")} style={{ marginBottom: 0 }}>
                  <MonthsInput guide={guideMonths} />
                </Form.Item>
              </div>
            )}
          </div>
        )}
                  <Form.Item name="variety" label={t("garden.variety")}>
                    <Input maxLength={240} />
                  </Form.Item>
                  {!initial && packets.length > 0 && (
                    <Form.Item name="packet" label={t("garden.packetFrom")}>
                      <Select
                        allowClear
                        options={packets.map((p) => ({
                          value: p.id,
                          label: p.kind === "packet"
                            ? t("garden.packetOption", {
                                name: [p.species, p.variety, p.year].filter(Boolean).join(" · "),
                                n: packetLeft(ui.rows, p.id),
                              })
                            : "",
                        }))}
                        onChange={(id) => {
                          const p = packets.find((r) => r.id === id);
                          if (p?.kind === "packet" && !form.getFieldValue("species")) {
                            form.setFieldsValue({ species: p.species, variety: p.variety });
                            pickSpecies(p.species);
                          }
                        }}
                      />
                    </Form.Item>
                  )}
                  {!initial && packet && (
                    <Form.Item
                      name="used"
                      label={t("garden.used")}
                      extra={continuous ? t("garden.usedEachBatch") : undefined}
                    >
                      <InputNumber style={{ width: "100%" }} min={1} max={100000} precision={0} />
                    </Form.Item>
                  )}
                  {lifecycle === "seasonal" && (
                    <Form.Item name="days" label={t("garden.days")} extra={t("garden.quick.daysHint")}>
                      <InputNumber style={{ width: "100%" }} min={1} max={3650} precision={0} />
                    </Form.Item>
                  )}
                  {initial && (
                    <Form.Item name="transplant" label={t("garden.transplant")}>
                      <Input type="date" />
                    </Form.Item>
                  )}
                  <Form.Item name="group" label={t("garden.group")}>
                    <Select options={groups.map((value) => ({ value, label: t(`garden.${value}`) }))} />
                  </Form.Item>
                  <Form.Item name="notes" label={t("garden.notes")} style={{ marginBottom: 0 }}>
                    <Input.TextArea maxLength={2000} />
                  </Form.Item>
                </>
              ),
            },
          ]}
        />
      </Form>
    </Modal>
  );
}

/**
 * Trasplantar: pasar una planta a otro lugar, o repartir plantines del almácigo en macetas.
 * Con menos plantas que el total, las que van quedan como planta nueva en el destino.
 */
export function MoveForm({
  lot,
  close,
  onSaved,
}: {
  lot: GardenRow<Lot>;
  close: () => void;
  onSaved: (lotId: string) => void;
}) {
  const { t } = useI18n();
  const ui = useGardenUI();
  const actor = useCurrentUser();
  const [form] = Form.useForm();
  const [busy, setBusy] = useState(false);
  const total = lot.plantCount ?? 0;
  const count: number | undefined = Form.useWatch("count", form);
  const splitting = total > 1 && count != null && count < total;

  return (
    <Modal
      open
      title={t("garden.moveTitle", { name: plantName(lot) })}
      okText={t("garden.moveSave")}
      cancelText={t("garden.cancel")}
      confirmLoading={busy}
      onCancel={() => !busy && close()}
      onOk={() => form.submit()}
    >
      <Typography.Paragraph type="secondary">
        {t("garden.moveFrom", { place: placePath(ui.rows, lot.parent) })}
      </Typography.Paragraph>
      <Form
        form={form}
        layout="vertical"
        initialValues={{ date: dayjs().format("YYYY-MM-DD"), newType: "pot", count: total > 1 ? total : undefined }}
        onFinish={async (values) => {
          if (busy) return;
          setBusy(true);
          const result = await ui.run(() =>
            movePlant(actor, lot.id, {
              ...placeTarget(values, values.place),
              date: values.date,
              ...(total > 1 && values.count ? { count: Number(values.count) } : {}),
            }),
          );
          setBusy(false);
          if (result) onSaved(result.lotId);
        }}
      >
        <PlaceField name="place" label={t("garden.moveTo")} exclude={lot.parent} />
        {total > 1 && (
          <Form.Item
            name="count"
            label={t("garden.moveCount")}
            extra={splitting ? t("garden.moveSplitHint", { n: total - (count ?? 0) }) : t("garden.moveAllHint", { n: total })}
          >
            <InputNumber style={{ width: "100%" }} min={1} max={total} precision={0} />
          </Form.Item>
        )}
        <DateField name="date" label={t("garden.moveDate")} />
      </Form>
    </Modal>
  );
}

const LOOSE = "__loose";

/**
 * Mover una maceta, un macetero o un almácigo: adentro de otro lugar, a uno nuevo o suelto. Las
 * plantas van con él y la bitácora anota de dónde a dónde.
 */
export function MovePlaceForm({ place, close, onSaved }: { place: GardenRow<Bed>; close: () => void; onSaved: () => void }) {
  const { t } = useI18n();
  const ui = useGardenUI();
  const actor = useCurrentUser();
  const [form] = Form.useForm();
  const [busy, setBusy] = useState(false);
  const target: string | undefined = Form.useWatch("target", form);
  const newType: AreaType = Form.useWatch("newType", form) ?? "bed";
  return (
    <Modal
      open
      title={t("garden.movePlaceTitle", { name: place.name })}
      okText={t("garden.movePlaceAction")}
      cancelText={t("garden.cancel")}
      confirmLoading={busy}
      onCancel={() => !busy && close()}
      onOk={() => form.submit()}
    >
      {place.within && (
        <Typography.Paragraph type="secondary">{t("garden.moveFrom", { place: placePath(ui.rows, place.within) })}</Typography.Paragraph>
      )}
      <Form
        form={form}
        layout="vertical"
        initialValues={{ date: dayjs().format("YYYY-MM-DD"), newType: "bed" }}
        onFinish={async (values) => {
          if (busy) return;
          setBusy(true);
          const ok = await ui.run(() =>
            movePlace(actor, place.id, {
              date: values.date,
              ...(values.target === NEW_PLACE
                ? { newPlace: { name: String(values.newName ?? "").trim(), areaType: values.newType ?? "bed" } }
                : values.target === LOOSE
                  ? {}
                  : { within: values.target }),
            }),
          );
          setBusy(false);
          if (ok) onSaved();
        }}
      >
        <Form.Item name="target" label={t("garden.moveTo")} rules={[{ required: true, message: t("garden.placeMissing") }]}>
          <Select
            showSearch
            optionFilterProp="label"
            options={[
              ...placeOptions(ui.rows, place.id).filter((o) => o.value !== place.within),
              ...(place.within ? [{ value: LOOSE, label: t("garden.moveLoose") }] : []),
              { value: NEW_PLACE, label: t("garden.quick.newPlace") },
            ]}
          />
        </Form.Item>
        {target === NEW_PLACE && (
          <>
            <Form.Item name="newType" label={t("garden.placeType")}>
              <Select options={areaTypes.map((type) => ({ value: type, label: t(PLACE_META[type].label) }))} />
            </Form.Item>
            <Form.Item name="newName" label={t("garden.quick.placeName")} rules={[{ required: true, whitespace: true, message: t("garden.placeNameMissing") }]}>
              <Input maxLength={240} placeholder={t(`garden.placeNamePlaceholder.${newType}`)} />
            </Form.Item>
          </>
        )}
        <DateField name="date" label={t("garden.moveDate")} />
      </Form>
    </Modal>
  );
}
