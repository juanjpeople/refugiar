"use client";

import { AutoComplete, Button, Flex, Form, Input, InputNumber, Modal, Popconfirm, Select, Typography, theme } from "antd";
import { useLiveQuery } from "dexie-react-hooks";
import { useState } from "react";
import { FilterChips } from "@/components/ui";
import { useI18n } from "@/i18n";
import type { Locale } from "@/i18n/config";
import { useCurrentUser } from "@/lib/auth/session";
import { db } from "@/lib/db";
import { formatUnit } from "@/features/inventory/format";
import { crops, findCrop, sowingMonths } from "../crops";
import { areaM2, tasksFor, treatmentCategories, type GardenRow, type Product, type Routine, type Task } from "../domain";
import { addGardenRecord, removeRoutine } from "../service";
import { MonthsInput, packetLeft, TASK_META, targetName, useGardenUI } from "./shared";

const EVERY_PRESETS = [1, 2, 3, 7, 15, 30];
const AMOUNT_UNITS = ["gr", "kg", "ml", "litros", "unidades"] as const;

/**
 * Qué se repite y cada cuánto: regar, fertilizar, cortar el pasto, tratar una plaga, podar o
 * sembrar otra tanda. Fertilizar y tratar descuentan el insumo del stock cada vez que se marca.
 */
export function RoutineForm({
  parent,
  initial,
  preset,
  close,
  onSaved,
}: {
  parent: string;
  initial?: GardenRow<Routine>;
  preset?: Partial<Routine>;
  close: () => void;
  onSaved: () => void;
}) {
  const { t, locale } = useI18n();
  const { token } = theme.useToken();
  const lang = locale as Locale;
  const ui = useGardenUI();
  const actor = useCurrentUser();
  const [form] = Form.useForm();
  const [busy, setBusy] = useState(false);
  const [task, setTask] = useState<Task>(initial?.task ?? preset?.task ?? "water");
  const every: number | undefined = Form.useWatch("every", form);
  const species: string = Form.useWatch("species", form) ?? "";
  const productId: string | undefined = Form.useWatch("productId", form);
  const packet: string | undefined = Form.useWatch("packet", form);
  const target = ui.rows.find((r) => r.id === parent);
  const place = target?.kind === "lot" ? ui.rows.find((r) => r.id === target.parent) : target;
  const surface = target?.kind === "lot" && !target.loose ? areaM2(target) : place?.kind === "bed" ? areaM2(place) : 0;
  const treatment = task === "treat";
  const products = ui.rows
    .filter((r): r is GardenRow<Product> => r.kind === "product")
    .filter((p) => !p.category || treatmentCategories.includes(p.category) === treatment)
    .sort((a, b) => a.name.localeCompare(b.name, locale));
  const product = products.find((p) => p.id === productId);
  const stock = useLiveQuery(
    () => (product?.inventoryId ? db.inventory.get(product.inventoryId) : undefined),
    [product?.inventoryId],
  );
  const crop = findCrop(species);
  const packets = ui.rows.filter((r) => r.kind === "packet");
  const autoDose = product?.rate && product.unit?.endsWith("/m²") && surface > 0;
  const cropOptions = crops
    .map((c) => ({ value: c.name[lang], label: c.name[lang] }))
    .filter((o) => !species || o.label.toLocaleLowerCase().includes(species.toLocaleLowerCase()))
    .sort((a, b) => a.label.localeCompare(b.label, locale))
    .slice(0, 12);

  return (
    <Modal
      open
      title={t(initial ? "garden.routineEditTitle" : "garden.routineNew")}
      cancelText={t("garden.cancel")}
      onCancel={() => !busy && close()}
      footer={(_, { OkBtn, CancelBtn }) => (
        <Flex justify="space-between" gap={token.marginXS} wrap>
          {initial ? (
            <Popconfirm
              title={t("garden.routineDeleteConfirm")}
              okText={t("garden.routineDelete")}
              cancelText={t("garden.cancel")}
              onConfirm={async () => {
                const ok = await ui.run(async () => {
                  await removeRoutine(actor, initial.id);
                  return true;
                });
                if (ok) onSaved();
              }}
            >
              <Button danger>{t("garden.routineDelete")}</Button>
            </Popconfirm>
          ) : (
            <span />
          )}
          <Flex gap={token.marginXS}>
            <CancelBtn />
            <OkBtn />
          </Flex>
        </Flex>
      )}
      okText={t("garden.save")}
      confirmLoading={busy}
      onOk={() => form.submit()}
    >
      <Typography.Paragraph type="secondary">{targetName(ui.rows, parent)}</Typography.Paragraph>
      <Form
        form={form}
        layout="vertical"
        initialValues={{
          every: initial?.every ?? preset?.every ?? 2,
          months: initial?.months ?? preset?.months ?? [],
          label: initial?.label ?? preset?.label,
          productId: initial?.productId ?? preset?.productId,
          amount: initial?.amount,
          amountUnit: initial?.amountUnit ?? "gr",
          species: initial?.species ?? preset?.species,
          packet: initial?.packet,
          seeds: initial?.seeds ?? 1,
          since: initial?.since,
          notes: initial?.notes,
        }}
        onFinish={async (values) => {
          if (busy) return;
          setBusy(true);
          const withProduct = task === "fertilize" || task === "treat";
          const data: Routine = {
            kind: "routine",
            parent,
            task,
            every: Number(values.every),
            ...(values.months?.length && values.months.length < 12 ? { months: values.months } : {}),
            ...(task === "other" ? { label: String(values.label ?? "").trim() } : {}),
            ...(withProduct && values.productId ? { productId: values.productId } : {}),
            ...(withProduct && values.amount ? { amount: Number(values.amount), amountUnit: values.amountUnit } : {}),
            ...(task === "sow" ? { species: String(values.species ?? "").trim() } : {}),
            ...(task === "sow" && values.packet ? { packet: values.packet, seeds: Number(values.seeds) || 1 } : {}),
            ...(values.since ? { since: values.since } : {}),
            ...(initial?.snoozed ? { snoozed: initial.snoozed } : {}),
            ...(values.notes?.trim() ? { notes: values.notes.trim() } : {}),
          };
          const id = await ui.run(() => addGardenRecord(actor, data, undefined, initial?.id));
          setBusy(false);
          if (id) onSaved();
        }}
      >
        <Form.Item label={t("garden.routineWhat")} required>
          <FilterChips
            label={t("garden.routineWhat")}
            value={task}
            onChange={(next) => {
              setTask(next);
              if (next === "sow" && crop) form.setFieldValue("months", sowingMonths(crop, ui.region));
            }}
            options={tasksFor(ui.rows, parent).concat(initial?.task === "mow" && !tasksFor(ui.rows, parent).includes("mow") ? ["mow"] : []).map((value) => {
              const Icon = TASK_META[value].icon;
              return { value, label: t(TASK_META[value].label), color: TASK_META[value].color, icon: <Icon aria-hidden /> };
            })}
          />
        </Form.Item>
        {task === "other" && (
          <Form.Item
            name="label"
            label={t("garden.routineLabel")}
            rules={[{ required: true, whitespace: true, message: t("garden.routineLabelMissing") }]}
          >
            <Input maxLength={120} placeholder={t("garden.routineLabelPlaceholder")} />
          </Form.Item>
        )}
        {task === "sow" && (
          <>
            <Typography.Paragraph type="secondary">{t("garden.routineSowHint")}</Typography.Paragraph>
            <Form.Item
              name="species"
              label={t("garden.routineSpecies")}
              rules={[{ required: true, whitespace: true, message: t("garden.quick.whatMissing") }]}
            >
              <AutoComplete
                options={cropOptions}
                placeholder={t("garden.plantWhatPlaceholder")}
                onSelect={(value: string) => {
                  const found = findCrop(value);
                  if (found) form.setFieldValue("months", sowingMonths(found, ui.region));
                }}
              />
            </Form.Item>
            {packets.length > 0 && (
              <Form.Item name="packet" label={t("garden.packetFrom")} extra={t("garden.routinePacketHint")}>
                <Select
                  allowClear
                  options={packets.map((p) => ({
                    value: p.id,
                    label:
                      p.kind === "packet"
                        ? t("garden.packetOption", {
                            name: [p.species, p.variety, p.year].filter(Boolean).join(" · "),
                            n: packetLeft(ui.rows, p.id),
                          })
                        : "",
                  }))}
                />
              </Form.Item>
            )}
            {packet && (
              <Form.Item name="seeds" label={t("garden.usedEachBatch")}>
                <InputNumber style={{ width: "100%" }} min={1} max={100000} precision={0} />
              </Form.Item>
            )}
          </>
        )}
        {(task === "fertilize" || task === "treat") && (
          <>
            <Form.Item
              name="productId"
              label={t("garden.routineProduct")}
              extra={products.length ? undefined : t("garden.routineNoProducts")}
            >
              <Select
                allowClear
                showSearch
                optionFilterProp="label"
                options={products.map((p) => ({ value: p.id, label: [p.name, p.brand].filter(Boolean).join(" · ") }))}
                onChange={(id) => {
                  const chosen = products.find((p) => p.id === id);
                  if (chosen?.inventoryId) {
                    void db.inventory.get(chosen.inventoryId).then((item) => {
                      if (item && (AMOUNT_UNITS as readonly string[]).includes(item.unit))
                        form.setFieldValue("amountUnit", item.unit);
                    });
                  }
                }}
              />
            </Form.Item>
            <Form.Item
              label={t("garden.routineAmount")}
              extra={autoDose ? t("garden.routineAmountAuto", { m2: surface.toLocaleString(locale, { maximumFractionDigits: 2 }) }) : t("garden.routineAmountHint")}
            >
              <Flex gap={token.marginXS}>
                <Form.Item name="amount" noStyle>
                  <InputNumber style={{ flex: 1 }} min={0.001} max={100000} aria-label={t("garden.routineAmount")} />
                </Form.Item>
                <Form.Item name="amountUnit" noStyle>
                  <Select
                    style={{ width: token.controlHeight * 4 }}
                    aria-label={t("garden.spentUnit")}
                    options={AMOUNT_UNITS.map((unit) => ({ value: unit, label: formatUnit(t, 2, unit) }))}
                  />
                </Form.Item>
              </Flex>
            </Form.Item>
            {stock && (
              <Typography.Paragraph type="secondary" style={{ marginTop: -token.marginXS }}>
                {t("garden.stockLeft", { qty: [stock.quantity.toLocaleString(locale), formatUnit(t, stock.quantity, stock.unit)].join(" ") })}
              </Typography.Paragraph>
            )}
          </>
        )}
        <Form.Item label={t("garden.routineEvery")} required>
          <Flex vertical gap={token.marginXS}>
            <Flex gap={token.marginXS} wrap>
              {EVERY_PRESETS.map((days) => (
                <Button key={days} size="small" type={every === days ? "primary" : "default"} onClick={() => form.setFieldValue("every", days)}>
                  {t("garden.every", { count: days })}
                </Button>
              ))}
            </Flex>
            <Form.Item name="every" noStyle rules={[{ required: true }]}>
              <InputNumber style={{ width: "100%" }} min={1} max={365} precision={0} suffix={t("garden.daysUnit")} aria-label={t("garden.routineEvery")} />
            </Form.Item>
          </Flex>
        </Form.Item>
        <Form.Item name="months" label={t("garden.months")} extra={t("garden.monthsHint")}>
          <MonthsInput guide={task === "sow" && crop ? sowingMonths(crop, ui.region) : undefined} />
        </Form.Item>
        <Form.Item name="since" label={t("garden.routineSince")} extra={t("garden.routineSinceHint")}>
          <Input type="date" />
        </Form.Item>
        <Form.Item name="notes" label={t("garden.notes")} style={{ marginBottom: 0 }}>
          <Input.TextArea maxLength={2000} />
        </Form.Item>
      </Form>
    </Modal>
  );
}
