"use client";

import { Col, Collapse, Form, Input, InputNumber, Modal, Row, Segmented, Select, Typography, theme } from "antd";
import { useState } from "react";
import { ChoiceCards, IconTile } from "@/components/ui";
import { useI18n } from "@/i18n";
import { useCurrentUser } from "@/lib/auth/session";
import { areaTypes, type AreaType, type Bed, type GardenRow } from "../domain";
import { addGardenRecord } from "../service";
import { PLACE_META, placeOptions, useGardenUI } from "./shared";

/**
 * Alta o edición de un lugar: qué es, cómo se llama y si está adentro de otro. Las medidas, el sol
 * y el sustrato son optativos; con medidas, la app calcula dosis por m².
 */
export function PlaceForm({
  initial,
  prefill,
  close,
  onSaved,
}: {
  initial?: GardenRow<Bed>;
  prefill?: { within?: string; areaType?: AreaType };
  close: () => void;
  onSaved: (id: string) => void;
}) {
  const { t, locale } = useI18n();
  const { token } = theme.useToken();
  const ui = useGardenUI();
  const actor = useCurrentUser();
  const [form] = Form.useForm();
  const [busy, setBusy] = useState(false);
  const [unit, setUnit] = useState<"cm" | "m">(initial && initial.width >= 500 ? "m" : "cm");
  const [type, setType] = useState<AreaType>(initial?.areaType ?? prefill?.areaType ?? "pot");
  const width = Form.useWatch("width", form);
  const length = Form.useWatch("length", form);
  const scale = unit === "m" ? 100 : 1;
  const m2 = width > 0 && length > 0 ? (width * scale * length * scale) / 10000 : 0;

  function switchUnit(next: "cm" | "m") {
    if (next === unit) return;
    const factor = next === "m" ? 0.01 : 100;
    const w = form.getFieldValue("width");
    const l = form.getFieldValue("length");
    form.setFieldsValue({
      width: w ? Number((w * factor).toFixed(2)) : w,
      length: l ? Number((l * factor).toFixed(2)) : l,
    });
    setUnit(next);
  }

  const initialSize = (value: number | undefined) => (value && value > 0 ? (unit === "m" ? value / 100 : value) : undefined);

  return (
    <Modal
      open
      title={t(initial ? "garden.placeEdit" : "garden.placeNew")}
      okText={t("garden.save")}
      cancelText={t("garden.cancel")}
      confirmLoading={busy}
      onCancel={() => !busy && close()}
      onOk={() => form.submit()}
    >
      <Form
        form={form}
        layout="vertical"
        initialValues={{
          name: initial?.name,
          within: initial?.within ?? prefill?.within,
          width: initialSize(initial?.width),
          length: initialSize(initial?.length),
          sun: initial?.sun || undefined,
          soil: initial?.soil,
          notes: initial?.notes,
        }}
        onFinish={async (values) => {
          if (busy) return;
          setBusy(true);
          const size = (value: number | null | undefined) => (value && value > 0 ? Math.round(value * scale) : 0);
          const w = size(values.width);
          const l = size(values.length);
          const data: Bed = {
            kind: "bed",
            name: String(values.name ?? "").trim(),
            areaType: type,
            ...(values.within ? { within: values.within } : {}),
            x: initial?.x ?? 0,
            y: initial?.y ?? 0,
            width: w && l ? w : 0,
            length: w && l ? l : 0,
            sun: Number(values.sun) || 0,
            soil: String(values.soil ?? "").trim(),
            ...(values.notes?.trim() ? { notes: values.notes.trim() } : {}),
          };
          const id = await ui.run(() => addGardenRecord(actor, data, undefined, initial?.id));
          setBusy(false);
          if (id) onSaved(id);
        }}
      >
        <Form.Item label={t("garden.placeType")} required>
          <ChoiceCards
            aria-label={t("garden.placeType")}
            compact
            value={type}
            onChange={setType}
            options={areaTypes.map((value) => ({
              value,
              title: t(PLACE_META[value].label),
              description: t(PLACE_META[value].hint),
              leading: <IconTile icon={PLACE_META[value].icon} color={PLACE_META[value].color} size={token.controlHeight} />,
            }))}
          />
        </Form.Item>
        <Form.Item
          name="name"
          label={t("garden.name")}
          rules={[{ required: true, whitespace: true, message: t("garden.placeNameMissing") }]}
        >
          <Input maxLength={240} placeholder={t(`garden.placeNamePlaceholder.${type}`)} autoFocus={!initial} />
        </Form.Item>
        <Form.Item name="within" label={t("garden.placeWithin")} extra={t("garden.placeWithinHint")}>
          <Select allowClear placeholder={t("garden.placeWithinNone")} options={placeOptions(ui.rows, initial?.id)} />
        </Form.Item>
        <Collapse
          size="small"
          defaultActiveKey={type === "lawn" || (initial && initial.width > 0) ? ["details"] : []}
          items={[
            {
              key: "details",
              label: t("garden.bedDetails"),
              forceRender: true,
              children: (
                <>
                  <Typography.Paragraph type="secondary">
                    {t(type === "lawn" ? "garden.measureHint" : "garden.placeDetailsHint")}
                  </Typography.Paragraph>
                  <Form.Item label={t("garden.sizeUnit")}>
                    <Segmented
                      value={unit}
                      onChange={(v) => switchUnit(v as "cm" | "m")}
                      options={[
                        { value: "cm", label: t("garden.cm") },
                        { value: "m", label: t("garden.meters") },
                      ]}
                    />
                  </Form.Item>
                  <Row gutter={token.marginSM}>
                    <Col span={12}>
                      <Form.Item name="width" label={t(unit === "m" ? "garden.widthM" : "garden.width")}>
                        <InputNumber style={{ width: "100%" }} min={unit === "m" ? 0.05 : 1} max={100000} precision={unit === "m" ? 2 : 0} />
                      </Form.Item>
                    </Col>
                    <Col span={12}>
                      <Form.Item name="length" label={t(unit === "m" ? "garden.lengthM" : "garden.length")}>
                        <InputNumber style={{ width: "100%" }} min={unit === "m" ? 0.05 : 1} max={100000} precision={unit === "m" ? 2 : 0} />
                      </Form.Item>
                    </Col>
                  </Row>
                  {m2 > 0 && (
                    <Typography.Paragraph type="secondary">
                      {t("garden.surfaceM2", { m2: m2.toLocaleString(locale, { maximumFractionDigits: 2 }) })}
                    </Typography.Paragraph>
                  )}
                  <Form.Item name="sun" label={t("garden.sun")}>
                    <InputNumber style={{ width: "100%" }} min={0} max={24} precision={0} />
                  </Form.Item>
                  <Form.Item name="soil" label={t("garden.soil")}>
                    <Input maxLength={240} />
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
