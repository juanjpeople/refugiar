"use client";

import { AutoComplete, Button, Collapse, Flex, Form, Input, InputNumber, Modal, Segmented, Select, Typography, theme } from "antd";
import dayjs from "dayjs";
import { useState } from "react";
import { Callout } from "@/components/ui";
import { useI18n } from "@/i18n";
import type { Locale } from "@/i18n/config";
import type { MessageKey } from "@/i18n/translate";
import { crops, cropWindows, findCrop } from "../crops";
import { groups, propagations, regions, type GardenRow } from "../domain";
import { QUICK_PLACE_SIZE, type QuickSowInput } from "../service";

type PlaceType = keyof typeof QUICK_PLACE_SIZE;
const NEW_PLACE = "__new";
const PLACE_TYPES: PlaceType[] = ["pot", "bed", "orchard"];

function plain(value: string) {
  return value.trim().toLocaleLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "");
}

/** Anotar una siembra en segundos: qué, cuándo y dónde. Lo demás es optativo. */
export function QuickSow({
  rows,
  placeId,
  close,
  save,
}: {
  rows: GardenRow[];
  /** Lugar elegido de antemano (por ejemplo, desde la tarjeta de un cantero). */
  placeId?: string;
  close: () => void;
  save: (input: QuickSowInput) => Promise<void>;
}) {
  const { t, locale } = useI18n();
  const { token } = theme.useToken();
  const lang = locale as Locale;
  const [form] = Form.useForm();
  const [busy, setBusy] = useState(false);
  const places = rows.filter((r) => r.kind === "bed" && (r.areaType !== "lawn" || r.id === placeId));
  const lastLot = rows
    .filter((r) => r.kind === "lot")
    .sort((a, b) => b.createdAt - a.createdAt)
    .find((l) => l.kind === "lot" && places.some((p) => p.id === l.parent));
  const initialPlace =
    placeId ?? (lastLot?.kind === "lot" ? lastLot.parent : undefined) ?? places[0]?.id ?? NEW_PLACE;
  const species: string = Form.useWatch("species", form) ?? "";
  const place: string = Form.useWatch("place", form) ?? initialPlace;
  const date: string = Form.useWatch("date", form) ?? dayjs().format("YYYY-MM-DD");
  const packet = Form.useWatch("packet", form);
  const crop = findCrop(species);
  const region = rows.find((r) => r.kind === "settings")?.region ?? regions[0];
  const month = Number(date.slice(5, 7));
  const inWindow =
    !crop || Object.values(cropWindows(crop, region).windows).some((months) => months?.includes(month));
  const packets = rows.filter((r) => r.kind === "packet");
  const query = plain(species);
  const options = crops
    .filter((c) => !query || [c.name.es, c.name.en, ...c.aliases].some((n) => plain(n).includes(query)))
    .map((c) => ({ value: c.name[lang], label: c.name[lang] }))
    .sort((a, b) => a.label.localeCompare(b.label, locale))
    .slice(0, 12);
  const label = (key: string) => t(`garden.${key}` as MessageKey);
  const quickDates = [
    { value: dayjs().format("YYYY-MM-DD"), label: t("garden.quick.today") },
    { value: dayjs().subtract(1, "day").format("YYYY-MM-DD"), label: t("garden.quick.yesterday") },
  ];

  function pickSpecies(value: string) {
    const found = findCrop(value);
    if (found) form.setFieldsValue({ group: found.group, days: found.days });
  }

  return (
    <Modal
      open
      title={t("garden.quick.title")}
      okText={t("garden.quick.save")}
      cancelText={label("cancel")}
      confirmLoading={busy}
      onCancel={() => !busy && close()}
      onOk={() => form.submit()}
    >
      <Form
        form={form}
        layout="vertical"
        preserve
        initialValues={{
          date: dayjs().format("YYYY-MM-DD"),
          place: initialPlace,
          placeType: "pot",
          group: "leaf",
          days: 60,
        }}
        onFinish={async (values) => {
          if (busy) return;
          setBusy(true);
          const found = findCrop(values.species ?? "");
          const isNew = values.place === NEW_PLACE;
          const placeType = (values.placeType ?? "pot") as PlaceType;
          try {
            await save({
              species: values.species,
              date: values.date,
              ...(isNew
                ? {
                    newPlace: {
                      name: values.placeName?.trim() || t(`garden.quick.type.${placeType}`),
                      areaType: placeType,
                    },
                  }
                : { placeId: values.place }),
              group: values.group ?? found?.group ?? "leaf",
              days: Number(values.days) || found?.days || 60,
              propagation: values.propagation,
              plantCount: values.plantCount || undefined,
              packet: values.packet,
              used: values.packet ? Number(values.used) || 1 : undefined,
              notes: values.notes,
            });
          } finally {
            setBusy(false);
          }
        }}
      >
        <Form.Item
          name="species"
          label={t("garden.quick.what")}
          rules={[{ required: true, whitespace: true, message: t("garden.quick.whatMissing") }]}
        >
          <AutoComplete
            options={options}
            onSelect={pickSpecies}
            onBlur={() => pickSpecies(form.getFieldValue("species") ?? "")}
            placeholder={t("garden.quick.whatPlaceholder")}
            autoFocus
          />
        </Form.Item>
        {crop && !inWindow && (
          <div style={{ marginBottom: token.margin }}>
            <Callout tone="neutral">
              {t("garden.outOfWindow", {
                month: new Date(2020, month - 1, 1).toLocaleString(locale, { month: "long" }),
                crop: crop.name[lang],
                region,
              })}
            </Callout>
          </div>
        )}
        <Form.Item label={t("garden.quick.when")} required>
          <Flex gap={token.marginXS} wrap align="center">
            <Form.Item name="date" noStyle rules={[{ required: true }]}>
              <Input type="date" style={{ width: "auto" }} max={dayjs().add(1, "year").format("YYYY-MM-DD")} />
            </Form.Item>
            {quickDates.map((d) => (
              <Button
                key={d.value}
                size="small"
                type={date === d.value ? "primary" : "default"}
                onClick={() => form.setFieldValue("date", d.value)}
              >
                {d.label}
              </Button>
            ))}
          </Flex>
        </Form.Item>
        <Form.Item name="place" label={t("garden.quick.where")} rules={[{ required: true }]}>
          <Select
            options={[
              ...places.map((p) => ({ value: p.id, label: p.kind === "bed" ? p.name : "" })),
              { value: NEW_PLACE, label: t("garden.quick.newPlace") },
            ]}
          />
        </Form.Item>
        {place === NEW_PLACE && (
          <>
            <Form.Item name="placeType" label={t("garden.quick.placeType")}>
              <Segmented
                block
                options={PLACE_TYPES.map((value) => ({ value, label: t(`garden.quick.type.${value}`) }))}
              />
            </Form.Item>
            <Form.Item name="placeName" label={t("garden.quick.placeName")} extra={t("garden.quick.placeHint")}>
              <Input maxLength={240} placeholder={t("garden.quick.placeNamePlaceholder")} />
            </Form.Item>
          </>
        )}
        <Collapse
          size="small"
          items={[
            {
              key: "more",
              label: t("garden.quick.more"),
              forceRender: true,
              children: (
                <>
                  <Form.Item name="propagation" label={label("propagation")}>
                    <Select
                      allowClear
                      options={propagations.map((value) => ({ value, label: label(value) }))}
                    />
                  </Form.Item>
                  <Form.Item name="plantCount" label={label("plantCount")}>
                    <InputNumber style={{ width: "100%" }} min={1} max={100000} precision={0} />
                  </Form.Item>
                  {packets.length > 0 && (
                    <Form.Item name="packet" label={label("packet")}>
                      <Select
                        allowClear
                        options={packets.map((p) => ({
                          value: p.id,
                          label: p.kind === "packet" ? [p.species, p.variety, p.year].filter(Boolean).join(" · ") : "",
                        }))}
                        onChange={(id) => {
                          const p = packets.find((r) => r.id === id);
                          if (p?.kind === "packet" && !form.getFieldValue("species")) {
                            form.setFieldValue("species", p.species);
                            pickSpecies(p.species);
                          }
                        }}
                      />
                    </Form.Item>
                  )}
                  {packet && (
                    <Form.Item name="used" label={label("used")} initialValue={1}>
                      <InputNumber style={{ width: "100%" }} min={1} max={100000} precision={0} />
                    </Form.Item>
                  )}
                  <Form.Item name="days" label={label("days")} extra={t("garden.quick.daysHint")}>
                    <InputNumber style={{ width: "100%" }} min={1} max={3650} precision={0} />
                  </Form.Item>
                  <Form.Item name="group" label={label("group")}>
                    <Select options={groups.map((value) => ({ value, label: label(value) }))} />
                  </Form.Item>
                  <Form.Item name="notes" label={label("notes")} style={{ marginBottom: 0 }}>
                    <Input.TextArea maxLength={2000} />
                  </Form.Item>
                </>
              ),
            },
          ]}
        />
        <Typography.Paragraph type="secondary" style={{ marginTop: token.margin, marginBottom: 0 }}>
          {t("garden.quick.footer")}
        </Typography.Paragraph>
      </Form>
    </Modal>
  );
}
