"use client";

import { Button, Flex, Form, Input, InputNumber, Modal, Select, Typography, theme } from "antd";
import dayjs from "dayjs";
import { useLiveQuery } from "dexie-react-hooks";
import { useEffect, useState, type ReactNode } from "react";
import { Callout } from "@/components/ui";
import { formatUnit } from "@/features/inventory/format";
import { useI18n } from "@/i18n";
import type { MessageKey } from "@/i18n/translate";
import { useCurrentUser } from "@/lib/auth/session";
import { db } from "@/lib/db";
import {
  areaM2,
  formatReadableDose,
  harvestDate,
  manualActions,
  regions,
  rowData,
  type Action,
  type Care,
  type GardenData,
  type GardenRow,
  type Product,
} from "../domain";
import { addGardenRecord, recordGroup } from "../service";
import { targetName, useGardenUI } from "./shared";

export type Editor = "packet" | "article" | "field" | "preparation" | "window" | Action;

const SPENT_UNITS = ["gr", "kg", "ml", "litros", "unidades"] as const;

/** Última fecha de carencia que alcanza a una planta: aplicaciones en ella o en todo su lugar. */
export function waitUntil(rows: GardenRow[], lotId: string) {
  const lot = rows.find((r) => r.id === lotId);
  if (lot?.kind !== "lot") return undefined;
  return rows
    .filter(
      (r): r is GardenRow<Care> =>
        r.kind === "care" &&
        r.action === "apply" &&
        (r.waitDays ?? 0) > 0 &&
        (r.parent === lotId || (r.parent === lot.parent && (r.affectedLots?.includes(lotId) ?? false))),
    )
    .map((r) => harvestDate(r.date, r.waitDays ?? 0))
    .sort()
    .pop();
}

/**
 * Registros de la bitácora (riego, aplicación, cosecha, foto…) y datos de la biblioteca (sobres,
 * preparados, campos, ventanas). Con `initial`, corrige un registro ya guardado.
 */
export function RecordForm({
  editor,
  parentId,
  group,
  onGroup,
  initial,
  suggested,
  cameraFile,
  close,
  onSaved,
}: {
  editor: Editor;
  parentId: string;
  group?: string[];
  onGroup?: (ids: string[]) => void;
  initial?: GardenRow;
  /** Valores iniciales sugeridos para un registro nuevo (por ejemplo, desde una ficha). */
  suggested?: Record<string, unknown>;
  cameraFile?: File;
  close: () => void;
  onSaved: (id: string) => void;
}) {
  const { t, locale } = useI18n();
  const { token } = theme.useToken();
  const ui = useGardenUI();
  const actor = useCurrentUser();
  const rows = ui.rows;
  const parent = rows.find((r) => r.id === parentId);
  const [form] = Form.useForm();
  const [file, setFile] = useState<File>();
  const [busy, setBusy] = useState(false);
  const productId: string | undefined = Form.useWatch("productId", form);
  const basis: number | undefined = Form.useWatch("basis", form);
  const date: string | undefined = Form.useWatch("date", form);
  const product = rows.find((r): r is GardenRow<Product> => r.id === productId && r.kind === "product");
  const stock = useLiveQuery(
    () => (product?.inventoryId ? db.inventory.get(product.inventoryId) : undefined),
    [product?.inventoryId],
  );
  const care = actions(editor);
  const label = (key: string) => t(`garden.${key}` as MessageKey);
  const field = (name: string, input: ReactNode, required = true, extra?: ReactNode) => (
    <Form.Item name={name} label={label(name)} extra={extra} rules={[{ required, message: label("invalid") }]}>
      {input}
    </Form.Item>
  );
  const text = (name: string, required = true) => field(name, <Input maxLength={240} />, required);
  const number = (name: string, min = 0, max = 100000, required = true, precision = 0) =>
    field(name, <InputNumber style={{ width: "100%" }} min={min} max={max} precision={precision} />, required);
  const choice = (name: string, values: readonly string[], required = true) =>
    field(name, <Select allowClear={!required} options={values.map((value) => ({ value, label: label(value) }))} />, required);
  const products = rows
    .filter((r): r is GardenRow<Product> => r.kind === "product")
    .sort((a, b) => a.name.localeCompare(b.name, locale));
  const definitions = rows.filter((r) => r.kind === "field").filter((f) => (f.appliesTo ?? "note") === editor);
  const harvests = rows.filter((r) => r.kind === "care" && r.action === "pick" && r.parent === parentId);
  const areaUnit = !!product?.unit?.endsWith("/m²");
  const place = parent?.kind === "lot" ? rows.find((r) => r.id === parent.parent) : parent;
  const parentArea = group && group.length > 1 ? 0 : Number(
    (parent?.kind === "lot" && !parent.loose ? areaM2(parent) : place?.kind === "bed" ? areaM2(place) : 0).toFixed(2),
  );
  const pickWait = editor === "pick" ? waitUntil(rows, parentId) : undefined;
  const pickDate = date ?? dayjs().format("YYYY-MM-DD");

  useEffect(() => {
    if (editor === "apply" && areaUnit && parentArea > 0 && !form.getFieldValue("basis"))
      form.setFieldValue("basis", parentArea);
  }, [editor, areaUnit, parentArea, form]);

  // Con dosis y base, lo usado se completa solo hasta que alguien lo cambie a mano.
  useEffect(() => {
    if (editor !== "apply" || !product?.rate || !product.unit || !basis || form.isFieldTouched("spent")) return;
    const total = Number((product.rate * basis).toFixed(3));
    form.setFieldsValue({ spent: total, spentUnit: product.unit.startsWith("g") ? "gr" : "ml" });
  }, [editor, product?.rate, product?.unit, basis, form]);

  useEffect(() => {
    if (editor === "apply" && stock && !form.isFieldTouched("spentUnit") && !product?.rate && SPENT_UNITS.includes(stock.unit as (typeof SPENT_UNITS)[number]))
      form.setFieldValue("spentUnit", stock.unit);
  }, [editor, stock, product?.rate, form]);

  const titleKey: MessageKey =
    editor === "article" ? "garden.articleTitle" : (`garden.${editor}` as MessageKey);

  return (
    <Modal
      open
      title={t(titleKey)}
      okText={label("save")}
      cancelText={label("cancel")}
      confirmLoading={busy}
      onCancel={() => !busy && close()}
      onOk={() => form.submit()}
    >
      {group && group.length > 1 ? (
        <Callout tone="neutral" title={group.map((id) => targetName(rows, id)).join(" · ")}>
          {t("garden.eachTarget")}
        </Callout>
      ) : care && parent && <Typography.Paragraph strong>{targetName(rows, parentId)}</Typography.Paragraph>}
      <Form
        form={form}
        layout="vertical"
        preserve={false}
        initialValues={{
          status: "started",
          date: dayjs().format("YYYY-MM-DD"),
          seedSource: "purchased",
          region: ui.region ?? regions[0],
          months: [dayjs().month() + 1],
          year: dayjs().year(),
          appliesTo: "note",
          spentUnit: "gr",
          ...(initial ? {} : suggested),
          ...initial,
          ...(initial?.kind === "field" ? { unitLabel: initial.unit } : {}),
          ...(initial?.kind === "care" ? { text: initial.note } : {}),
          ...(initial?.kind === "care" && initial.measurements
            ? { custom: Object.fromEntries(initial.measurements.map((m) => [m.fieldId, m.value])) }
            : {}),
        }}
        onFinish={async (values) => {
          if (busy) return;
          setBusy(true);
          const { text: note, custom, ...fields } = values;
          const measurements = definitions
            .filter((f) => custom?.[f.id] !== undefined && custom[f.id] !== "" && custom[f.id] !== null)
            .map((f) => ({ fieldId: f.id, name: f.name, unit: f.unit, value: String(custom[f.id]) }));
          const kept = initial ? rowData(initial) : {};
          const data = care
            ? {
                ...kept,
                ...fields,
                kind: "care",
                action: editor,
                parent: parentId,
                note: note ?? "",
                // Con un insumo guardado, la dosis se vuelve a calcular con lo nuevo.
                ...(editor === "apply" && fields.productId ? { dose: undefined } : {}),
                ...(measurements.length ? { measurements } : { measurements: undefined }),
              }
            : {
                ...kept,
                ...values,
                kind: editor,
                ...(editor === "field" ? { unit: values.unitLabel } : {}),
                ...(editor === "packet" ? { variety: values.variety ?? "" } : {}),
              };
          if (editor === "field") delete (data as Record<string, unknown>).unitLabel;
          if (group && onGroup) {
            const ids = await ui.run(() => recordGroup(actor, group, data as Care), true);
            setBusy(false);
            if (ids) onGroup(ids);
            return;
          }
          const id = await ui.run(() =>
            addGardenRecord(actor, data as GardenData, editor === "photo" ? (file ?? cameraFile) : undefined, initial?.id),
          );
          setBusy(false);
          if (id) onSaved(id);
        }}
      >
        {editor === "field" && (
          <>
            {text("name")}
            {choice("fieldType", ["number", "text"])}
            {choice("appliesTo", manualActions.filter((a) => a !== "water" && a !== "photo"))}
            {text("unitLabel", false)}
          </>
        )}
        {editor === "window" && (
          <>
            {field("region", <Select options={regions.map((value) => ({ value, label: value }))} />)}
            {text("place")}
            {text("species")}
            {text("variety", false)}
            {choice("method", ["direct", "nursery", "plantOut"])}
            {field(
              "months",
              <Select
                mode="multiple"
                options={Array.from({ length: 12 }, (_, i) => ({
                  value: i + 1,
                  label: new Date(2020, i, 1).toLocaleString(locale, { month: "long" }),
                }))}
              />,
            )}
            {field("instructions", <Input.TextArea maxLength={2000} />)}
          </>
        )}
        {editor === "preparation" && (
          <>
            {!initial && suggested?.ingredients !== undefined && (
              <Typography.Paragraph type="secondary">{t("garden.preparationPrefill")}</Typography.Paragraph>
            )}
            {text("name")}
            {text("place")}
            {field("date", <Input type="date" />)}
            {text("ingredients")}
            {field("instructions", <Input.TextArea maxLength={2000} />)}
            {field("inspectOn", <Input type="date" />)}
            {choice("status", ["started", "curing", "ready", "usedUp"])}
          </>
        )}
        {editor === "article" && (
          <>
            {text("name")}
            {text("article", false)}
            {field("instructions", <Input.TextArea maxLength={8000} />)}
          </>
        )}
        {editor === "packet" && (
          <>
            {text("species")}
            {text("variety", false)}
            {choice("seedSource", ["purchased", "collected", "exchanged"])}
            {text("origin", false)}
            {number("year", 1900, dayjs().year())}
            {field("count", <InputNumber style={{ width: "100%" }} min={0} max={100000} precision={0} />, true, t("garden.countHint"))}
            {field("testedOn", <Input type="date" />, false)}
            {number("tested", 1, 100000, false)}
            {number("sprouted", 0, 100000, false)}
          </>
        )}
        {care && (
          <>
            {field("date", <Input type="date" max={dayjs().add(1, "day").format("YYYY-MM-DD")} />)}
            {editor === "water" && (
              <Form.Item name="volumeLiters" label={label("volumeLiters")}>
                <InputNumber style={{ width: "100%" }} min={0.1} max={100000} precision={1} />
              </Form.Item>
            )}
            {editor === "mow" && (
              <Form.Item name="cutHeightCm" label={label("cutHeightCm")}>
                <InputNumber style={{ width: "100%" }} min={0.5} max={50} precision={1} />
              </Form.Item>
            )}
            {editor === "apply" && (
              <>
                <Form.Item name="productId" label={t("garden.applyWhich")} extra={products.length ? undefined : t("garden.routineNoProducts")}>
                  <Select
                    allowClear
                    showSearch
                    optionFilterProp="label"
                    options={products.map((p) => ({ value: p.id, label: [p.name, p.brand].filter(Boolean).join(" · ") }))}
                  />
                </Form.Item>
                {product ? (
                  <>
                    {(product.crop || product.instructions) && (
                      <Typography.Paragraph type="secondary">
                        {[product.crop, product.instructions].filter(Boolean).join(" · ")}
                      </Typography.Paragraph>
                    )}
                    {product.rate && product.unit && (
                      <>
                        {field(
                          "basis",
                          <InputNumber style={{ width: "100%" }} min={0.0001} max={100000} suffix={product.unit.split("/")[1]} />,
                          false,
                          areaUnit && parentArea > 0
                            ? t("garden.autoAreaBasis", { m2: parentArea.toLocaleString(locale, { maximumFractionDigits: 2 }) })
                            : undefined,
                        )}
                        {basis != null && basis > 0 && (
                          <div style={{ marginBottom: token.margin }}>
                            <Callout
                              tone={(product.waitDays ?? 0) > 0 ? "warning" : "primary"}
                              title={t("garden.calculatedDose", { dose: formatReadableDose(product.rate, basis, product.unit, locale) })}
                            >
                              {(product.waitDays ?? 0) > 0 && date
                                ? t("garden.firstHarvest", {
                                    date: new Date(harvestDate(date, product.waitDays ?? 0) + "T12:00:00").toLocaleDateString(locale),
                                  })
                                : t("garden.noWaitDays")}
                            </Callout>
                          </div>
                        )}
                      </>
                    )}
                  </>
                ) : (
                  <>
                    {text("product")}
                    {text("dose", false)}
                    {number("waitDays", 0, 3650, false)}
                  </>
                )}
                {product && (
                  <Form.Item
                    label={t("garden.spent")}
                    extra={
                      stock
                        ? t("garden.stockLeft", { qty: [stock.quantity.toLocaleString(locale), formatUnit(t, stock.quantity, stock.unit)].join(" ") })
                        : t("garden.spentNoStock")
                    }
                  >
                    <Flex gap={token.marginXS}>
                      <Form.Item name="spent" noStyle>
                        <InputNumber style={{ flex: 1 }} min={0.001} max={100000} aria-label={t("garden.spent")} />
                      </Form.Item>
                      <Form.Item name="spentUnit" noStyle>
                        <Select
                          style={{ width: token.controlHeight * 4 }}
                          aria-label={t("garden.spentUnit")}
                          options={SPENT_UNITS.map((unit) => ({ value: unit, label: formatUnit(t, 2, unit) }))}
                        />
                      </Form.Item>
                    </Flex>
                  </Form.Item>
                )}
              </>
            )}
            {editor === "pick" && (
              <>
                {pickWait && pickWait > pickDate && (
                  <div style={{ marginBottom: token.margin }}>
                    <Callout tone="warning" title={t("garden.pickWaitTitle")}>
                      {t("garden.pickWait", { date: new Date(pickWait + "T12:00:00").toLocaleDateString(locale) })}
                    </Callout>
                  </div>
                )}
                {number("grams", 1, 1000000, false)}
                {number("units", 1, 100000, false)}
              </>
            )}
            {editor === "taste" && (
              <>
                <Form.Item name="harvestId" label={label("pick")} rules={[{ required: true }]}>
                  <Select options={harvests.map((h) => ({ value: h.id, label: h.kind === "care" ? h.date : "" }))} />
                </Form.Item>
                {text("flavor")}
                {text("texture", false)}
                {text("aroma", false)}
              </>
            )}
            {editor === "photo" && !initial && (
              <Form.Item label={label("photo")} required>
                {(file || cameraFile) && <Typography.Paragraph>{t("garden.photoSelected")}</Typography.Paragraph>}
                <Flex gap={token.marginXS} wrap>
                  <Button onClick={() => document.getElementById("garden-photo-input")?.click()}>{t("garden.photoPick")}</Button>
                </Flex>
                <input
                  id="garden-photo-input"
                  aria-label={label("photo")}
                  type="file"
                  accept="image/*"
                  hidden
                  onChange={(e) => setFile(e.target.files?.[0])}
                />
              </Form.Item>
            )}
            {definitions.map((f) => (
              <Form.Item key={f.id} name={["custom", f.id]} label={[f.name, f.unit].filter(Boolean).join(" · ")}>
                {f.fieldType === "number" ? <InputNumber style={{ width: "100%" }} /> : <Input maxLength={240} />}
              </Form.Item>
            ))}
            {field("text", <Input.TextArea maxLength={2000} />, ["note", "pest"].includes(editor))}
          </>
        )}
      </Form>
    </Modal>
  );
}

function actions(editor: Editor) {
  return (manualActions as readonly string[]).includes(editor);
}
