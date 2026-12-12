"use client";

import { Button, Col, Collapse, Flex, Form, Input, InputNumber, Modal, Row, Segmented, Select, Switch, Typography, theme } from "antd";
import dayjs from "dayjs";
import { useEffect, useState } from "react";
import { useLiveQuery } from "dexie-react-hooks";
import { Callout, GardenMap } from "@/components/ui";
import { db } from "@/lib/db";
import { useI18n } from "@/i18n";
import type { MessageKey } from "@/i18n/translate";
import type { Locale } from "@/i18n/config";
import { crops, cropWindows, findCrop, suggestedPlants } from "../crops";
import {
  actions,
  areaM2,
  areaTypes,
  doseUnits,
  formatReadableDose,
  groups,
  harvestDate,
  propagations,
  regions,
  stages,
  type Action,
  type AreaType,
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

const AREA_KEY: Record<AreaType, MessageKey> = {
  bed: "garden.sectorBed",
  lawn: "garden.sectorLawn",
  pot: "garden.sectorPot",
  orchard: "garden.sectorOrchard",
};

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
  /** Valores iniciales sugeridos para un registro nuevo (por ejemplo, desde una ficha). */
  suggested?: Record<string, unknown>;
  cameraFile?: File;
  parent?: GardenRow;
  rows: GardenRow[];
  close: () => void;
  save: (data: GardenData, photo?: File) => Promise<void>;
}) {
  const { t, locale } = useI18n();
  const { token } = theme.useToken();
  const inventory = useLiveQuery(
    () => (editor === "product" ? db.inventory.orderBy("name").toArray() : []),
    [editor],
  );
  const [form] = Form.useForm();
  const [file, setFile] = useState<File>();
  const [busy, setBusy] = useState(false);
  const [sizeUnit, setSizeUnit] = useState<"cm" | "m">("cm");
  const productId = Form.useWatch("productId", form);
  const basis = Form.useWatch("basis", form);
  const applyDate = Form.useWatch("date", form);
  const watchWidth = Form.useWatch("width", form);
  const watchLength = Form.useWatch("length", form);
  const product = rows.find((r) => r.id === productId && r.kind === "product");
  const packet = Form.useWatch("packet", form);
  const watchSpecies = Form.useWatch("species", form);
  const watchPlants = Form.useWatch("plantCount", form);
  const placeOnMap = Form.useWatch("placeOnMap", form);
  /** Una siembra nueva o sin ubicar puede pasar al croquis; si no, queda suelta en el lugar. */
  const canPlace =
    editor === "lot" && parent?.kind === "bed" && (initial?.kind !== "lot" || initial.loose === true);
  const placing = canPlace && placeOnMap === true;
  const lang = locale as Locale;
  const region = rows.find((r) => r.kind === "settings")?.region ?? regions[0];
  const lotCrop = editor === "lot" ? findCrop(watchSpecies ?? "") : undefined;
  const lotDate: string =
    applyDate || (initial?.kind === "lot" ? initial.date : undefined) || dayjs().format("YYYY-MM-DD");
  const lotWidth = initial?.kind === "lot" ? initial.width : Number(watchWidth) || 0;
  const lotLength = initial?.kind === "lot" ? initial.length : Number(watchLength) || 0;
  const plants = lotCrop && lotWidth > 0 && lotLength > 0 ? suggestedPlants(lotCrop, lotWidth, lotLength) : 0;
  const sameFamily =
    lotCrop && lotCrop.family !== "other" && parent?.kind === "bed"
      ? [
          ...new Set(
            rows
              .filter((r) => r.kind === "lot" && r.parent === parent.id && r.id !== initial?.id)
              .filter((r) => r.kind === "lot" && r.date <= lotDate && dayjs(lotDate).diff(dayjs(r.date), "day") <= 365)
              .filter((r) => r.kind === "lot" && findCrop(r.species)?.family === lotCrop.family)
              .map((r) => (r.kind === "lot" ? r.species : "")),
          ),
        ]
      : [];
  const lotMonth = Number(lotDate.slice(5, 7));
  const inWindow =
    !lotCrop ||
    Object.values(cropWindows(lotCrop, region).windows).some((months) => months?.includes(lotMonth));
  const label = (key: string) => t(`garden.${key}` as MessageKey);
  const field = (name: string, input: React.ReactNode, required = true) => (
    <Form.Item name={name} label={label(name)} rules={[{ required, message: label("invalid") }]}>
      {input}
    </Form.Item>
  );
  const text = (name: string, required = true) => field(name, <Input maxLength={240} />, required);
  const number = (name: string, min = 0, max = 100000, required = true, precision = 0) =>
    field(
      name,
      <InputNumber style={{ width: "100%" }} min={min} max={max} precision={precision} />,
      required,
    );
  const choice = (name: string, values: readonly string[], required = true) =>
    field(
      name,
      <Select allowClear={!required} options={values.map((value) => ({ value, label: label(value) }))} />,
      required,
    );
  const products = rows.filter((r) => r.kind === "product");
  const definitions = rows
    .filter((r) => r.kind === "field")
    .filter((f) => (f.appliesTo ?? "note") === editor);
  const packets = rows.filter((r) => r.kind === "packet");
  const harvests = rows.filter((r) => r.kind === "care" && r.action === "pick" && r.parent === parent?.id);

  const areaUnit = product?.kind === "product" && (product.unit === "g/m²" || product.unit === "ml/m²");
  const parentArea =
    parent && (parent.kind === "bed" || parent.kind === "lot")
      ? Number(areaM2(parent).toFixed(2))
      : undefined;

  useEffect(() => {
    if (editor === "apply" && areaUnit && parentArea && parentArea > 0) {
      const current = form.getFieldValue("basis");
      if (!current) form.setFieldValue("basis", parentArea);
    }
  }, [editor, areaUnit, parentArea, form]);

  function switchBedUnit(next: "cm" | "m") {
    if (next === sizeUnit) return;
    const factor = next === "m" ? 0.01 : 100;
    const w = Number(form.getFieldValue("width") ?? 0);
    const l = Number(form.getFieldValue("length") ?? 0);
    const x = Number(form.getFieldValue("x") ?? 0);
    const y = Number(form.getFieldValue("y") ?? 0);
    form.setFieldsValue({
      width: Number((w * factor).toFixed(2)),
      length: Number((l * factor).toFixed(2)),
      x: Number((x * factor).toFixed(2)),
      y: Number((y * factor).toFixed(2)),
    });
    setSizeUnit(next);
  }

  const liveAreaM2 =
    watchWidth > 0 && watchLength > 0
      ? sizeUnit === "m"
        ? watchWidth * watchLength
        : (watchWidth * watchLength) / 10000
      : 0;

  const sizeFields = (
    <>
      <Row gutter={token.marginSM}>
        <Col span={12}>
          {number("width", sizeUnit === "m" && editor === "bed" ? 0.05 : 1, 100000, true, sizeUnit === "m" && editor === "bed" ? 2 : 0)}
        </Col>
        <Col span={12}>
          {number("length", sizeUnit === "m" && editor === "bed" ? 0.05 : 1, 100000, true, sizeUnit === "m" && editor === "bed" ? 2 : 0)}
        </Col>
        <Col span={12}>
          {number("x", 0, 100000, true, sizeUnit === "m" && editor === "bed" ? 2 : 0)}
        </Col>
        <Col span={12}>
          {number("y", 0, 100000, true, sizeUnit === "m" && editor === "bed" ? 2 : 0)}
        </Col>
      </Row>
      {editor === "bed" && liveAreaM2 > 0 && (
        <Typography.Paragraph type="secondary">
          {t("garden.surfaceM2", {
            m2: liveAreaM2.toLocaleString(locale, { maximumFractionDigits: 2 }),
          })}
        </Typography.Paragraph>
      )}
    </>
  );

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
          areaType: "bed",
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
          guideCrop: initial?.kind === "lot" ? findCrop(initial.species)?.id : undefined,
          ...(initial ? {} : suggested),
          ...initial,
          ...(initial?.kind === "field" ? { unitLabel: initial.unit } : {}),
        }}
        onFinish={async (values) => {
          if (busy) return;
          setBusy(true);
          delete values.guideCrop;
          const placed = values.placeOnMap === true;
          delete values.placeOnMap;
          const { text: note, custom, ...fields } = values;
          const measurements = definitions
            .filter((f) => custom?.[f.id] !== undefined && custom[f.id] !== "")
            .map((f) => ({ fieldId: f.id, name: f.name, unit: f.unit, value: String(custom[f.id]) }));
          const scale = editor === "bed" && sizeUnit === "m" ? 100 : 1;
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
                ...(editor === "bed"
                  ? {
                      width: Math.round(Number(values.width) * scale),
                      length: Math.round(Number(values.length) * scale),
                      x: Math.round(Number(values.x) * scale),
                      y: Math.round(Number(values.y) * scale),
                    }
                  : {}),
                ...(editor === "field" ? { unit: values.unitLabel } : {}),
                ...(editor === "lot" ? { parent: parent?.id, soil: "" } : {}),
                ...(canPlace ? { loose: !placed } : {}),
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
            {field("rate", <InputNumber style={{ width: "100%" }} min={0.0001} max={100000} />)}
            {field("unit", <Select options={doseUnits.map((value) => ({ value, label: value }))} />)}
            <Typography.Paragraph type="secondary" style={{ marginTop: -token.marginXS }}>
              {t("garden.productDoseHint")}
            </Typography.Paragraph>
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
            {field(
              "areaType",
              <Select options={areaTypes.map((value) => ({ value, label: t(AREA_KEY[value]) }))} />,
            )}
            {text("name")}
            <Collapse
              size="small"
              items={[
                {
                  key: "details",
                  label: t("garden.bedDetails"),
                  forceRender: true,
                  children: (
                    <>
                      <Typography.Paragraph type="secondary">{t("garden.bedDetailsHint")}</Typography.Paragraph>
                      <Form.Item label={t("garden.sizeUnit")}>
                        <Segmented
                          value={sizeUnit}
                          onChange={(v) => switchBedUnit(v as "cm" | "m")}
                          options={[
                            { value: "cm", label: t("garden.cm") },
                            { value: "m", label: t("garden.meters") },
                          ]}
                        />
                      </Form.Item>
                      {sizeFields}
                      {number("sun", 0, 24)}
                      {text("soil", false)}
                      {field("notes", <Input.TextArea maxLength={2000} />, false)}
                    </>
                  ),
                },
              ]}
            />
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
            <Form.Item name="guideCrop" label={label("guideCrop")} extra={t("garden.guideCropHint")}>
              <Select
                allowClear
                showSearch
                optionFilterProp="label"
                options={crops
                  .map((c) => ({ value: c.id, label: c.name[lang] }))
                  .sort((a, b) => a.label.localeCompare(b.label, locale))}
                onChange={(id) => {
                  const crop = crops.find((c) => c.id === id);
                  if (!crop) return;
                  form.setFieldsValue({
                    species: crop.name[lang],
                    group: crop.group,
                    days: crop.days,
                    propagation: crop.propagation,
                  });
                }}
              />
            </Form.Item>
            {text("species")}
            {text("variety", false)}
            {lotCrop && sameFamily.length > 0 && (
              <div style={{ marginBottom: token.margin }}>
                <Callout tone="warning" title={t("garden.rotationTitle")}>
                  {t("garden.rotationWarning", {
                    crops: sameFamily.join(", "),
                    family: t(`garden.families.${lotCrop.family}`),
                    crop: lotCrop.name[lang],
                  })}
                </Callout>
              </div>
            )}
            {lotCrop && !inWindow && (
              <div style={{ marginBottom: token.margin }}>
                <Callout tone="neutral">
                  {t("garden.outOfWindow", {
                    month: new Date(2020, lotMonth - 1, 1).toLocaleString(locale, { month: "long" }),
                    crop: lotCrop.name[lang],
                    region,
                  })}
                </Callout>
              </div>
            )}
            {choice("group", groups)}
            {choice("propagation", propagations, false)}
            {number("plantCount", 1, 100000, false)}
            {lotCrop && plants > 0 && (
              <Flex align="center" gap={token.marginXS} wrap style={{ marginTop: -token.marginXS, marginBottom: token.margin }}>
                <Typography.Text type="secondary">
                  {t("garden.plantsHint", { ...lotCrop.spacing, n: plants, w: lotWidth, l: lotLength })}
                </Typography.Text>
                {watchPlants !== plants && (
                  <Button size="small" onClick={() => form.setFieldValue("plantCount", plants)}>
                    {t("garden.usePlants", { n: plants })}
                  </Button>
                )}
              </Flex>
            )}
            {initial?.kind !== "lot" && choice("stage", stages.slice(0, -1))}
            {field("date", <Input type="date" />)}
            {field("transplant", <Input type="date" />, false)}
            {number("days", 1, 3650)}
            {field("notes", <Input.TextArea maxLength={2000} />, false)}
          </>
        )}
        {canPlace && (
          <Form.Item
            name="placeOnMap"
            label={t("garden.placeOnMap")}
            extra={t("garden.placeOnMapHint")}
            valuePropName="checked"
          >
            <Switch />
          </Form.Item>
        )}
        {placing && parent?.kind === "bed" && (
          <Form.Item shouldUpdate>
            {() => {
              const rect = form.getFieldsValue(["x", "y", "width", "length"]);
              const siblings = rows
                .filter((r) => r.kind === "lot")
                .filter((l) => l.parent === parent.id && l.stage !== "finished" && !l.loose && l.id !== initial?.id);
              return (
                <>
                  <Typography.Paragraph type="secondary" style={{ marginBottom: token.marginXS }}>
                    {t("garden.draw")}
                  </Typography.Paragraph>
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
        {placing && sizeFields}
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
                      <InputNumber
                        style={{ width: "100%" }}
                        min={0.0001}
                        max={100000}
                        addonAfter={product.unit.split("/")[1]}
                      />,
                    )}
                    {areaUnit && parentArea && parentArea > 0 && (
                      <Typography.Paragraph type="secondary" style={{ marginTop: -token.marginXS }}>
                        {t("garden.autoAreaBasis", {
                          m2: parentArea.toLocaleString(locale, { maximumFractionDigits: 2 }),
                        })}
                      </Typography.Paragraph>
                    )}
                    {basis > 0 && (
                      <div style={{ marginBottom: token.margin }}>
                        <Callout
                          tone={product.waitDays > 0 ? "warning" : "primary"}
                          title={t("garden.calculatedDose", {
                            dose: formatReadableDose(product.rate, basis, product.unit, locale),
                          })}
                        >
                          {product.waitDays > 0 && applyDate
                            ? t("garden.firstHarvest", {
                                date: new Date(
                                  harvestDate(applyDate, product.waitDays) + "T12:00:00",
                                ).toLocaleDateString(locale),
                              })
                            : t("garden.noWaitDays")}
                        </Callout>
                      </div>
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
                {f.fieldType === "number" ? (
                  <InputNumber style={{ width: "100%" }} />
                ) : (
                  <Input maxLength={240} />
                )}
              </Form.Item>
            ))}
            {field("text", <Input.TextArea maxLength={2000} />, ["note", "pest"].includes(editor))}
          </>
        )}
      </Form>
    </Modal>
  );
}
