"use client";

import { App, Button, Card, Collapse, Flex, Tag, Typography, theme } from "antd";
import { useLiveQuery } from "dexie-react-hooks";
import { AnimatePresence } from "framer-motion";
import { Beaker, FlaskConical, Package, Pencil, Plus, Recycle, ShoppingCart, Sprout } from "lucide-react";
import { useState } from "react";
import { EmptyState, IconTile, ListRow, SectionHeader, StockTag } from "@/components/ui";
import { Stagger, StaggerItem } from "@/components/motion";
import { ItemDrawer } from "@/features/inventory/components/ItemDrawer";
import { getStockStatus, type InventoryItem } from "@/features/inventory/domain";
import { formatQuantity } from "@/features/inventory/format";
import { addShoppingItem } from "@/features/shopping/service";
import { useI18n } from "@/i18n";
import { useCurrentUser } from "@/lib/auth/session";
import { db } from "@/lib/db";
import { findCrop } from "../crops";
import { supplyCategories, type FieldDefinition, type GardenRow, type Packet, type Preparation, type Product } from "../domain";
import { CATEGORY_COLOR, packetLeft, useGardenUI } from "./shared";

/**
 * Insumos: productos con su stock de Inventario, el banco de semillas y los preparados caseros.
 * Lo aplicado en la huerta baja del stock solo.
 */
export function SupplyList() {
  const { t, locale } = useI18n();
  const { token } = theme.useToken();
  const { message } = App.useApp();
  const actor = useCurrentUser();
  const ui = useGardenUI();
  const [stockOf, setStockOf] = useState<string | null>(null);
  const number = (value: number) => value.toLocaleString(locale, { maximumFractionDigits: 2 });
  const products = ui.rows
    .filter((r): r is GardenRow<Product> => r.kind === "product")
    .sort((a, b) => a.name.localeCompare(b.name, locale));
  const packets = ui.rows
    .filter((r): r is GardenRow<Packet> => r.kind === "packet")
    .sort((a, b) => a.species.localeCompare(b.species, locale));
  const preparations = ui.rows.filter((r): r is GardenRow<Preparation> => r.kind === "preparation");
  const fields = ui.rows.filter((r): r is GardenRow<FieldDefinition> => r.kind === "field");
  const linked = products.flatMap((p) => (p.inventoryId ? [p.inventoryId] : []));
  const stock = useLiveQuery(
    async () => new Map((await db.inventory.bulkGet(linked)).flatMap((item): [string, InventoryItem][] => (item ? [[item.id, item]] : []))),
    [linked.join()],
  );
  const onList = useLiveQuery(async () => {
    const active = await db.shoppingList.filter((row) => !row.boughtAt && !!row.inventoryItemId).toArray();
    return new Set(active.map((row) => row.inventoryItemId!));
  }, []);
  const groups = supplyCategories
    .map((category) => ({
      category,
      items: products.filter((p) => (p.category ?? "other") === category),
    }))
    .filter((g) => g.items.length > 0);

  return (
    <Stagger style={{ display: "flex", flexDirection: "column", gap: token.marginLG }}>
      <StaggerItem>
        <SectionHeader
          icon={FlaskConical}
          color="gold"
          title={t("garden.suppliesTitle")}
          description={t("garden.suppliesDescription")}
          extra={
            ui.manage && (
              <Button type="primary" icon={<Plus aria-hidden />} onClick={() => ui.addSupply()}>
                {t("garden.addSupply")}
              </Button>
            )
          }
        />
        {groups.length === 0 ? (
          <Card>
            <EmptyState icon={FlaskConical} title={t("garden.suppliesEmpty")} description={t("garden.suppliesEmptyHint")} />
          </Card>
        ) : (
          <Flex vertical gap={token.margin}>
            {groups.map(({ category, items }) => (
              <Flex key={category} vertical gap={token.marginXS}>
                <Typography.Text strong>{t(`garden.category.${category}`)}</Typography.Text>
                <Card styles={{ body: { padding: 0 } }}>
                  <AnimatePresence initial={false}>
                    {items.map((p, index) => {
                      const item = p.inventoryId ? stock?.get(p.inventoryId) : undefined;
                      return (
                        <ListRow
                          key={p.id}
                          index={index}
                          divider={index < items.length - 1}
                          leading={<IconTile icon={category === "substrate" || category === "amendment" ? Package : FlaskConical} color={CATEGORY_COLOR[category]} size={token.controlHeightLG} />}
                          title={p.name}
                          meta={
                            <Flex wrap gap={token.marginXXS} align="center">
                              {item ? (
                                <>
                                  <StockTag status={getStockStatus(item)} />
                                  <Typography.Text type="secondary">{formatQuantity(t, item.quantity, item.unit, number)}</Typography.Text>
                                </>
                              ) : (
                                <Typography.Text type="secondary">{t(p.inventoryId ? "garden.stockMissing" : "garden.noStock")}</Typography.Text>
                              )}
                              {p.brand && <Tag variant="filled">{p.brand}</Tag>}
                              {p.rate && p.unit && (
                                <Tag variant="filled">
                                  {number(p.rate)} {p.unit}
                                </Tag>
                              )}
                              {(p.waitDays ?? 0) > 0 && (
                                <Tag color="warning" variant="filled">
                                  {t("garden.waitDaysTag", { n: p.waitDays ?? 0 })}
                                </Tag>
                              )}
                            </Flex>
                          }
                          onOpen={item ? () => setStockOf(item.id) : ui.manage ? () => ui.addSupply(p.id) : undefined}
                          openLabel={t(item ? "garden.viewStock" : "garden.edit")}
                          trailing={
                            ui.manage && (
                              <Flex gap={token.marginXXS} align="center">
                                {item && getStockStatus(item) !== "ok" && (
                                  onList?.has(item.id) ? (
                                    <Tag color="blue" variant="filled" style={{ marginInlineEnd: 0 }}>
                                      {t("garden.alreadyInShopping")}
                                    </Tag>
                                  ) : (
                                    <Button
                                      size="small"
                                      icon={<ShoppingCart aria-hidden />}
                                      onClick={() => {
                                        const qty = Math.max(1, Math.ceil((item.minThreshold ?? 1) - item.quantity));
                                        void ui
                                          .run(() => addShoppingItem(actor, { name: item.name, quantity: qty, unit: item.unit, inventoryItemId: item.id }), true)
                                          .then((ok) => ok && message.success(t("garden.addedToShopping")));
                                      }}
                                    >
                                      {t("garden.addToShopping")}
                                    </Button>
                                  )
                                )}
                                <Button type="text" icon={<Pencil aria-hidden />} aria-label={t("garden.edit")} onClick={() => ui.addSupply(p.id)} />
                              </Flex>
                            )
                          }
                        />
                      );
                    })}
                  </AnimatePresence>
                </Card>
              </Flex>
            ))}
          </Flex>
        )}
      </StaggerItem>

      <StaggerItem>
        <SectionHeader
          icon={Sprout}
          color="green"
          title={t("garden.packets")}
          description={t("garden.packetsDescription")}
          extra={
            ui.manage && (
              <Button icon={<Plus aria-hidden />} onClick={() => ui.record("packet", "")}>
                {t("garden.newPacket")}
              </Button>
            )
          }
        />
        {packets.length === 0 ? (
          <Card>
            <EmptyState icon={Sprout} title={t("garden.emptyPackets")} description={t("garden.emptyPacketsHint")} />
          </Card>
        ) : (
          <Card styles={{ body: { padding: 0 } }}>
            <AnimatePresence initial={false}>
              {packets.map((p, index) => {
                const left = packetLeft(ui.rows, p.id);
                const crop = findCrop(p.species);
                const age = new Date().getFullYear() - p.year;
                const old = crop?.seedYears != null && age > crop.seedYears;
                return (
                  <ListRow
                    key={p.id}
                    index={index}
                    divider={index < packets.length - 1}
                    leading={<IconTile icon={Sprout} color={left > 0 ? "green" : "gold"} size={token.controlHeightLG} />}
                    title={[p.species, p.variety].filter(Boolean).join(" · ")}
                    meta={
                      <Flex wrap gap={token.marginXXS} align="center">
                        <Tag color={left > 0 ? "success" : "warning"} variant="filled">
                          {t("garden.seedsLeft", { count: left })}
                        </Tag>
                        <Tag variant="filled">{p.year}</Tag>
                        {p.tested && p.sprouted != null && (
                          <Tag variant="filled">{t("garden.viability", { n: Math.round((p.sprouted / p.tested) * 100) })}</Tag>
                        )}
                        {old && (
                          <Tag color="warning" variant="filled">
                            {t("garden.seedOld")}
                          </Tag>
                        )}
                      </Flex>
                    }
                    onOpen={ui.manage ? () => ui.record("packet", "", { id: p.id }) : undefined}
                    openLabel={t("garden.edit")}
                    trailing={
                      ui.manage &&
                      left > 0 && (
                        <Button
                          size="small"
                          icon={<Sprout aria-hidden />}
                          onClick={() => ui.addPlant({ species: p.species, packet: p.id })}
                        >
                          {t("garden.sowFromPacket")}
                        </Button>
                      )
                    }
                  />
                );
              })}
            </AnimatePresence>
          </Card>
        )}
      </StaggerItem>

      <StaggerItem>
        <SectionHeader
          icon={Recycle}
          color="lime"
          title={t("garden.preparationsTitle")}
          description={t("garden.preparationsDescription")}
          extra={
            ui.manage && (
              <Button icon={<Plus aria-hidden />} onClick={() => ui.record("preparation", "")}>
                {t("garden.preparation")}
              </Button>
            )
          }
        />
        {preparations.length === 0 ? (
          <Card>
            <EmptyState icon={Recycle} title={t("garden.preparationsEmpty")} />
          </Card>
        ) : (
          <Card styles={{ body: { padding: 0 } }}>
            {preparations.map((r, index) => (
              <ListRow
                key={r.id}
                index={index}
                divider={index < preparations.length - 1}
                leading={<IconTile icon={Recycle} color={r.status === "ready" ? "green" : "lime"} size={token.controlHeightLG} />}
                title={r.name}
                meta={
                  <Flex wrap gap={token.marginXXS} align="center">
                    <Tag color={r.status === "ready" ? "success" : "default"} variant="filled">
                      {t(`garden.${r.status}`)}
                    </Tag>
                    <Typography.Text type="secondary">
                      {r.place} · {t("garden.inspectOnDate", { date: new Date(r.inspectOn + "T12:00:00").toLocaleDateString(locale) })}
                    </Typography.Text>
                  </Flex>
                }
                onOpen={ui.manage ? () => ui.record("preparation", "", { id: r.id }) : undefined}
                openLabel={t("garden.edit")}
              />
            ))}
          </Card>
        )}
      </StaggerItem>

      {ui.manage && (
        <StaggerItem>
          <Collapse
              size="small"
              items={[
                {
                  key: "fields",
                  label: (
                    <Flex align="center" gap={token.marginXS}>
                      <Beaker aria-hidden />
                      {t("garden.fieldsTitle")}
                    </Flex>
                  ),
                  children: (
                    <Flex vertical gap={token.marginSM}>
                      <Typography.Paragraph type="secondary" style={{ margin: 0 }}>
                        {t("garden.fieldsHint")}
                      </Typography.Paragraph>
                      {fields.map((f) => (
                        <Flex key={f.id} align="center" justify="space-between" gap={token.marginXS} wrap>
                          <Flex wrap gap={token.marginXXS} align="center">
                            <Typography.Text>{f.name}</Typography.Text>
                            <Tag variant="filled">{t(`garden.${f.fieldType}`)}</Tag>
                            {f.appliesTo && <Tag variant="filled">{t(`garden.${f.appliesTo}`)}</Tag>}
                            {f.unit && <Tag variant="filled">{f.unit}</Tag>}
                          </Flex>
                          <Button size="small" onClick={() => ui.record("field", "", { id: f.id })}>
                            {t("garden.edit")}
                          </Button>
                        </Flex>
                      ))}
                      <Button icon={<Plus aria-hidden />} onClick={() => ui.record("field", "")} style={{ alignSelf: "start" }}>
                        {t("garden.field")}
                      </Button>
                    </Flex>
                  ),
                },
              ]}
            />
        </StaggerItem>
      )}
      <ItemDrawer itemId={stockOf} onClose={() => setStockOf(null)} />
    </Stagger>
  );
}
