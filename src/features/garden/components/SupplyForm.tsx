"use client";

import { Col, Collapse, Form, Input, InputNumber, Modal, Row, Segmented, Select, Typography, theme } from "antd";
import { useState } from "react";
import { Callout, FilterChips } from "@/components/ui";
import { useI18n } from "@/i18n";
import { useCurrentUser } from "@/lib/auth/session";
import { formatUnit } from "@/features/inventory/format";
import { useInventoryOptions } from "@/features/shopping/hooks";
import { useContainers } from "@/features/storage/hooks";
import { doseUnits, supplyCategories, type GardenRow, type Product, type SupplyCategory } from "../domain";
import { addSupply } from "../service";
import { CATEGORY_COLOR, useGardenUI } from "./shared";

const STOCK_UNITS = ["gr", "kg", "ml", "litros", "unidades"] as const;
type StockMode = "new" | "link" | "none";

/**
 * Un insumo de la huerta: fertilizante, insecticida, sustrato. Su stock vive en Inventario y baja
 * solo al anotar una aplicación. La dosis y la carencia de la etiqueta son optativas.
 */
export function SupplyForm({
  initial,
  close,
  onSaved,
}: {
  initial?: GardenRow<Product>;
  close: () => void;
  onSaved: (id: string) => void;
}) {
  const { t } = useI18n();
  const { token } = theme.useToken();
  const ui = useGardenUI();
  const actor = useCurrentUser();
  const containers = useContainers();
  const inventory = useInventoryOptions();
  const [form] = Form.useForm();
  const [busy, setBusy] = useState(false);
  const [category, setCategory] = useState<SupplyCategory>(initial?.category ?? "fertilizer");
  const [mode, setMode] = useState<StockMode>(initial ? (initial.inventoryId ? "link" : "none") : "new");
  const noPlaces = containers !== undefined && containers.length === 0;
  const unit: string = Form.useWatch("stockUnit", form) ?? "gr";
  const articles = ui.rows.filter((r) => r.kind === "article");

  const containerOptions = [...new Set((containers ?? []).map((c) => c.spaceName))].map((space) => ({
    label: space,
    title: space,
    options: (containers ?? []).filter((c) => c.spaceName === space).map((c) => ({ value: c.id, label: c.path })),
  }));

  return (
    <Modal
      open
      title={t(initial ? "garden.supplyEdit" : "garden.supplyNew")}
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
          brand: initial?.brand,
          inventoryId: initial?.inventoryId,
          stockUnit: "gr",
          stockMin: 0,
          rate: initial?.rate,
          unit: initial?.unit ?? "g/m²",
          waitDays: initial?.waitDays,
          crop: initial?.crop,
          instructions: initial?.instructions,
          article: initial?.article,
          articleIds: initial?.articleIds,
        }}
        onFinish={async (values) => {
          if (busy) return;
          setBusy(true);
          const product: Product = {
            kind: "product",
            name: String(values.name ?? "").trim(),
            category,
            ...(values.brand?.trim() ? { brand: values.brand.trim() } : {}),
            ...(values.rate ? { rate: Number(values.rate), unit: values.unit } : {}),
            ...(values.waitDays != null && values.waitDays !== "" ? { waitDays: Number(values.waitDays) } : {}),
            ...(values.crop?.trim() ? { crop: values.crop.trim() } : {}),
            ...(values.instructions?.trim() ? { instructions: values.instructions.trim() } : {}),
            ...(values.article?.trim() ? { article: values.article.trim() } : {}),
            ...(values.articleIds?.length ? { articleIds: values.articleIds } : {}),
            ...(mode === "link" && values.inventoryId ? { inventoryId: values.inventoryId } : {}),
          };
          const stock =
            mode === "new" && values.containerId
              ? {
                  containerId: values.containerId,
                  item: {
                    name: product.name,
                    quantity: Number(values.stockQty) || 0,
                    unit: values.stockUnit,
                    minThreshold: Number(values.stockMin) || 0,
                    autoSuggest: true,
                    reusable: false,
                  },
                }
              : undefined;
          const id = await ui.run(() => addSupply(actor, product, stock, initial?.id));
          setBusy(false);
          if (id) onSaved(id);
        }}
      >
        <Form.Item name="name" label={t("garden.name")} rules={[{ required: true, whitespace: true, message: t("garden.supplyNameMissing") }]}>
          <Input maxLength={240} placeholder={t("garden.supplyNamePlaceholder")} autoFocus={!initial} />
        </Form.Item>
        <Form.Item label={t("garden.supplyCategory")} required>
          <FilterChips
            label={t("garden.supplyCategory")}
            value={category}
            onChange={setCategory}
            options={supplyCategories.map((value) => ({
              value,
              label: t(`garden.category.${value}`),
              color: CATEGORY_COLOR[value],
            }))}
          />
        </Form.Item>
        <Form.Item name="brand" label={t("garden.brand")}>
          <Input maxLength={240} />
        </Form.Item>
        <Form.Item label={t("garden.supplyStock")} extra={t(`garden.supplyStockHint.${mode}`)}>
          <Segmented
            block
            value={mode}
            onChange={(value) => setMode(value as StockMode)}
            options={[
              ...(initial?.inventoryId ? [] : [{ value: "new", label: t("garden.supplyStockNew") }]),
              { value: "link", label: t("garden.supplyStockLink") },
              { value: "none", label: t("garden.supplyStockNone") },
            ]}
          />
        </Form.Item>
        {mode === "new" &&
          (noPlaces ? (
            <div style={{ marginBottom: token.margin }}>
              <Callout tone="neutral">{t("garden.supplyNoPlaces")}</Callout>
            </div>
          ) : (
            <>
              <Row gutter={token.marginSM}>
                <Col span={12}>
                  <Form.Item name="stockQty" label={t("garden.supplyQty")} rules={[{ required: true, message: t("garden.supplyQtyMissing") }]}>
                    <InputNumber style={{ width: "100%" }} min={0} max={1000000} />
                  </Form.Item>
                </Col>
                <Col span={12}>
                  <Form.Item name="stockUnit" label={t("garden.spentUnit")}>
                    <Select options={STOCK_UNITS.map((value) => ({ value, label: formatUnit(t, 2, value) }))} />
                  </Form.Item>
                </Col>
              </Row>
              <Form.Item name="containerId" label={t("garden.supplyWhere")} rules={[{ required: true, message: t("garden.supplyWhereMissing") }]}>
                <Select showSearch optionFilterProp="label" options={containerOptions} placeholder={t("garden.supplyWherePlaceholder")} />
              </Form.Item>
              <Form.Item name="stockMin" label={t("garden.supplyMin")} extra={t("garden.supplyMinHint", { unit: formatUnit(t, 2, unit) })}>
                <InputNumber style={{ width: "100%" }} min={0} max={1000000} />
              </Form.Item>
            </>
          ))}
        {mode === "link" && (
          <Form.Item name="inventoryId" label={t("garden.inventoryId")} rules={[{ required: true, message: t("garden.supplyLinkMissing") }]}>
            <Select
              showSearch
              optionFilterProp="label"
              options={(inventory ?? []).map(({ item, place }) => ({
                value: item.id,
                label: [item.name, place].filter(Boolean).join(" · "),
              }))}
            />
          </Form.Item>
        )}
        <Collapse
          size="small"
          defaultActiveKey={initial?.rate || initial?.waitDays ? ["dose"] : []}
          items={[
            {
              key: "dose",
              label: t("garden.supplyDose"),
              forceRender: true,
              children: (
                <>
                  <Typography.Paragraph type="secondary">{t("garden.productDoseHint")}</Typography.Paragraph>
                  <Row gutter={token.marginSM}>
                    <Col span={12}>
                      <Form.Item name="rate" label={t("garden.rate")}>
                        <InputNumber style={{ width: "100%" }} min={0.0001} max={100000} />
                      </Form.Item>
                    </Col>
                    <Col span={12}>
                      <Form.Item name="unit" label={t("garden.unit")}>
                        <Select options={doseUnits.map((value) => ({ value, label: value }))} />
                      </Form.Item>
                    </Col>
                  </Row>
                  <Form.Item name="waitDays" label={t("garden.waitDays")} extra={t("garden.waitDaysHint")}>
                    <InputNumber style={{ width: "100%" }} min={0} max={3650} precision={0} />
                  </Form.Item>
                  <Form.Item name="crop" label={t("garden.crop")}>
                    <Input maxLength={240} />
                  </Form.Item>
                  <Form.Item name="instructions" label={t("garden.instructions")}>
                    <Input.TextArea maxLength={2000} />
                  </Form.Item>
                  <Form.Item name="article" label={t("garden.article")}>
                    <Input maxLength={2000} inputMode="url" />
                  </Form.Item>
                  {articles.length > 0 && (
                    <Form.Item name="articleIds" label={t("garden.articleIds")} style={{ marginBottom: 0 }}>
                      <Select mode="multiple" options={articles.map((a) => ({ value: a.id, label: a.kind === "article" ? a.name : "" }))} />
                    </Form.Item>
                  )}
                </>
              ),
            },
          ]}
        />
      </Form>
    </Modal>
  );
}
