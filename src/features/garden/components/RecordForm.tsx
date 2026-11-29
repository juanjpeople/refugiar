"use client";

import { Form, Input, InputNumber, Modal, Select, Typography } from "antd";
import dayjs from "dayjs";
import { useState } from "react";
import { useLiveQuery } from "dexie-react-hooks";
import { GardenMap } from "@/components/ui";
import { db } from "@/lib/db";
import { useT } from "@/i18n";
import type { MessageKey } from "@/i18n/translate";
import {
  actions,
  regions,
  doseUnits,
  groups,
  stages,
  type Action,
  type GardenData,
  type GardenRow,
} from "../domain";

export type Editor =
  | "bed"
  | "lot"
  | "packet"
  | "product"
  | "article"
  | "field"
  | "preparation"
  | "window"
  | Action;
export function RecordForm({
  editor,
  parent,
  rows,
  initial,
  suggested,
  cameraFile,
  close,
  save,
}: {
  editor: Editor;
  initial?: GardenRow;
  suggested?: string;
  cameraFile?: File;
  parent?: GardenRow;
  rows: GardenRow[];
  close: () => void;
  save: (data: GardenData, photo?: File) => Promise<void>;
}) {
  const t = useT();
  const inventory = useLiveQuery(
    () => (editor === "product" ? db.inventory.orderBy("name").toArray() : []),
    [editor],
  );
  const [form] = Form.useForm();
  const [file, setFile] = useState<File>();
  const [busy, setBusy] = useState(false);
  const productId = Form.useWatch("productId", form);
  const basis = Form.useWatch("basis", form);
  const product = rows.find((r) => r.id === productId && r.kind === "product");
  const packet = Form.useWatch("packet", form);
  const label = (key: string) => t(`garden.${key}` as MessageKey);
  const field = (name: string, input: React.ReactNode, required = true) => (
    <Form.Item name={name} label={label(name)} rules={[{ required, message: label("invalid") }]}>
      {input}
    </Form.Item>
  );
  const text = (name: string, required = true) => field(name, <Input maxLength={240} />, required);
  const number = (name: string, min = 0, max = 100000, required = true) =>
    field(name, <InputNumber min={min} max={max} precision={0} />, required);
  const choice = (name: string, values: readonly string[]) =>
    field(name, <Select options={values.map((value) => ({ value, label: label(value) }))} />);
  const products = rows.filter((r) => r.kind === "product");
  const definitions = rows
    .filter((r) => r.kind === "field")
    .filter((f) => (f.appliesTo ?? "note") === editor);
  const packets = rows.filter((r) => r.kind === "packet");
  const harvests = rows.filter((r) => r.kind === "care" && r.action === "pick" && r.parent === parent?.id);
  return (
    <Modal
      open
      title={t(editor === "article" ? "garden.articleTitle" : `garden.${editor}`)}
      okText={label("save")}
      cancelText={label("cancel")}
      confirmLoading={busy}
      onCancel={() => !busy && close()}
      onOk={() => form.submit()}
    >
      {(editor === "lot" || actions.includes(editor as Action)) && parent && (
        <Typography.Paragraph strong>
          {parent.kind === "bed"
            ? parent.name
            : parent.kind === "lot"
              ? [parent.species, parent.variety].filter(Boolean).join(" · ")
              : null}
        </Typography.Paragraph>
      )}
      <Form
        form={form}
        layout="vertical"
        preserve={false}
        initialValues={{
          name: suggested,
          status: "started",
          x:
            editor === "bed"
              ? Math.max(0, ...rows.filter((r) => r.kind === "bed").map((b) => b.x + b.width + 30))
              : 0,
          y: 0,
          width: parent?.kind === "bed" ? parent.width : 100,
          length: parent?.kind === "bed" ? parent.length : 200,
          sun: 6,
          date: dayjs().format("YYYY-MM-DD"),
          stage: "seed",
          group: "leaf",
          seedSource: "purchased",
          region: rows.find((r) => r.kind === "settings")?.region ?? regions[0],
          months: [dayjs().month() + 1],
          year: dayjs().year(),
          appliesTo: "note",
          ...initial,
          ...(initial?.kind === "field" ? { unitLabel: initial.unit } : {}),
        }}
        onFinish={async (values) => {
          if (busy) return;
          setBusy(true);
          const { text: note, custom, ...fields } = values;
          const measurements = definitions
            .filter((f) => custom?.[f.id] !== undefined && custom[f.id] !== "")
            .map((f) => ({ fieldId: f.id, name: f.name, unit: f.unit, value: String(custom[f.id]) }));
          const data = actions.includes(editor as Action)
            ? {
                ...fields,
                kind: "care",
                action: editor,
                parent: parent?.id,
                note: note ?? "",
                ...(measurements.length ? { measurements } : {}),
              }
            : {
                ...values,
                kind: editor,
                ...(editor === "field" ? { unit: values.unitLabel } : {}),
                ...(editor === "lot" ? { parent: parent?.id, soil: "" } : {}),
                ...(editor === "lot" || editor === "packet" ? { variety: values.variety ?? "" } : {}),
              };
          try {
            await save(data as GardenData, editor === "photo" ? (file ?? cameraFile) : undefined);
          } finally {
            setBusy(false);
          }
        }}
      >
        {editor === "field" && (
          <>
            {text("name")}
            {choice("fieldType", ["number", "text"])}
            {choice(
              "appliesTo",
              actions.filter((a) => a !== "water" && a !== "photo"),
            )}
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
                options={Array.from({ length: 12 }, (_, i) => ({ value: i + 1, label: i + 1 }))}
              />,
            )}
            {field("instructions", <Input.TextArea maxLength={2000} />)}
          </>
        )}
        {editor === "preparation" && (
          <>
            {text("name")}
            {text("place")}
            {field("date", <Input type="date" />)}
            {text("ingredients")}
            {field("instructions", <Input.TextArea maxLength={2000} />)}
            {field("inspectOn", <Input type="date" />)}
            {choice("status", ["started", "curing", "ready", "usedUp"])}
          </>
        )}
        {editor === "product" && (
          <>
            {field(
              "inventoryId",
              <Select
                allowClear
                showSearch
                optionFilterProp="label"
                options={inventory?.map((r) => ({ value: r.id, label: r.name }))}
                onChange={(id) => {
                  const item = inventory?.find((r) => r.id === id);
                  if (item) form.setFieldValue("name", item.name);
                }}
              />,
              false,
            )}
            {text("name")}
            {text("brand", false)}
            {text("crop")}
            {field("rate", <InputNumber min={0.0001} max={100000} />)}
            {field("unit", <Select options={doseUnits.map((value) => ({ value, label: value }))} />)}
            {number("waitDays", 0, 3650)}
            {text("instructions")}
            {text("article", false)}
            {field(
              "articleIds",
              <Select
                mode="multiple"
                options={rows
                  .filter((r) => r.kind === "article")
                  .map((a) => ({ value: a.id, label: a.name }))}
              />,
              false,
            )}
          </>
        )}
        {editor === "article" && (
          <>
            {text("name")}
            {text("article", false)}
            {field("instructions", <Input.TextArea maxLength={8000} />)}
          </>
        )}
        {editor === "bed" && (
          <>
            {text("name")}
            {text("soil")}
            {number("sun", 0, 24)}
          </>
        )}
        {editor === "lot" && (
          <>
            {initial?.kind !== "lot" &&
              field(
                "packet",
                <Select
                  allowClear
                  options={packets.map((p) => ({
                    value: p.id,
                    label: [p.species, p.variety, p.year].join(" · "),
                  }))}
                  onChange={(id) => {
                    const p = packets.find((r) => r.id === id);
                    if (p) form.setFieldsValue({ species: p.species, variety: p.variety });
                  }}
                />,
                false,
              )}
            {initial?.kind !== "lot" && packet && number("used", 1)}
            {text("species")}
            {text("variety", false)}
            {choice("group", groups)}
            {initial?.kind !== "lot" && choice("stage", stages.slice(0, -1))}
            {initial?.kind !== "lot" && field("date", <Input type="date" />)}
            {field("transplant", <Input type="date" />, false)}
            {number("days", 1, 3650)}
          </>
        )}
        {editor === "lot" && initial?.kind !== "lot" && parent?.kind === "bed" && (
          <Form.Item shouldUpdate>
            {() => {
              const rect = form.getFieldsValue(["x", "y", "width", "length"]);
              const siblings = rows
                .filter((r) => r.kind === "lot")
                .filter((l) => l.parent === parent.id && l.stage !== "finished");
              return (
                <>
                  <p>{t("garden.draw")}</p>
                  <GardenMap
                    bounds={parent}
                    label={t("garden.draw")}
                    selected="selection"
                    plots={[
                      ...siblings.map((l) => ({ ...l, name: l.species })),
                      { ...rect, id: "selection", name: t("garden.lot") },
                    ]}
                    onSelect={() => {}}
                    onDraw={(r) => form.setFieldsValue(r)}
                  />
                </>
              );
            }}
          </Form.Item>
        )}
        {(editor === "bed" || (editor === "lot" && initial?.kind !== "lot")) && (
          <>
            {number("width", 1)}
            {number("length", 1)}
            {number("x")}
            {number("y")}
          </>
        )}
        {editor === "packet" && (
          <>
            {text("species")}
            {text("variety", false)}
            {choice("seedSource", ["purchased", "collected", "exchanged"])}
            {text("origin")}
            {number("year", 1900, dayjs().year())}
            {number("count")}
            {field("testedOn", <Input type="date" />, false)}
            {number("tested", 1, 100000, false)}
            {number("sprouted", 0, 100000, false)}
          </>
        )}
        {actions.includes(editor as Action) && (
          <>
            {field("date", <Input type="date" />)}
            {editor === "apply" && (
              <>
                {field(
                  "productId",
                  <Select allowClear options={products.map((p) => ({ value: p.id, label: p.name }))} />,
                  false,
                )}
                {product?.kind === "product" ? (
                  <>
                    <Typography.Paragraph>
                      {product.crop} · {product.rate} {product.unit} · {product.instructions}
                    </Typography.Paragraph>
                    {field(
                      "basis",
                      <InputNumber min={0.0001} max={100000} addonAfter={product.unit.split("/")[1]} />,
                    )}
                    {basis > 0 && (
                      <Typography.Text>
                        {t("garden.dose")} · {Number((basis * product.rate).toFixed(4))}{" "}
                        {product.unit.split("/")[0]}
                      </Typography.Text>
                    )}
                  </>
                ) : (
                  <>
                    {text("product")}
                    {text("dose")}
                    {number("waitDays", 0, 3650)}
                  </>
                )}
              </>
            )}
            {editor === "pick" && (
              <>
                {number("grams", 1, 1000000, false)}
                {number("units", 1, 100000, false)}
              </>
            )}
            {editor === "taste" && (
              <>
                <Form.Item name="harvestId" label={label("pick")} rules={[{ required: true }]}>
                  <Select
                    options={harvests.map((h) => ({ value: h.id, label: h.kind === "care" ? h.date : "" }))}
                  />
                </Form.Item>
                {text("flavor")}
                {text("texture", false)}
                {text("aroma", false)}
              </>
            )}
            {editor === "photo" && (
              <Form.Item label={label("photo")} required>
                {(file || cameraFile) && (
                  <Typography.Paragraph>{t("garden.photoSelected")}</Typography.Paragraph>
                )}
                <input
                  aria-label={label("photo")}
                  type="file"
                  accept="image/*"
                  onChange={(e) => setFile(e.target.files?.[0])}
                />
              </Form.Item>
            )}
            {definitions.map((f) => (
              <Form.Item
                key={f.id}
                name={["custom", f.id]}
                label={[f.name, f.unit].filter(Boolean).join(" · ")}
              >
                {f.fieldType === "number" ? <InputNumber /> : <Input maxLength={240} />}
              </Form.Item>
            ))}
            {field("text", <Input.TextArea maxLength={2000} />, ["note", "pest"].includes(editor))}
          </>
        )}
      </Form>
    </Modal>
  );
}
