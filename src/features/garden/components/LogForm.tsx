"use client";

import { Flex, Modal, Select, Typography, theme } from "antd";
import { Sprout } from "lucide-react";
import { useState } from "react";
import { FilterChips } from "@/components/ui";
import { useI18n } from "@/i18n";
import { actionsFor, type Action, type Bed, type Care, type GardenRow, type Lot } from "../domain";
import { ACTION_META, placePath, plantName, useGardenUI } from "./shared";

type Choice = "sow" | Action;
/** Lo más común primero. Cortar el pasto aparece solo si hay césped. */
const CHOICES: Choice[] = ["water", "sow", "pick", "photo", "apply", "pest", "note", "mow", "prune", "thin"];

/**
 * Anotar en un toque: qué hiciste y dónde. Regar se guarda acá mismo; sembrar abre la siembra
 * (que crea el lugar si hace falta) y lo demás abre su registro con la fecha de hoy.
 */
export function LogForm({ parent, close }: { parent?: string; close: () => void }) {
  const { t } = useI18n();
  const { token } = theme.useToken();
  const ui = useGardenUI();
  const { rows } = ui;
  const lots = rows.filter((r): r is GardenRow<Lot> => r.kind === "lot" && r.stage !== "finished");
  const places = rows.filter((r): r is GardenRow<Bed> => r.kind === "bed");
  // Lo último que se tocó va primero: casi siempre se vuelve a anotar en el mismo lugar.
  const touched = new Map<string, number>();
  for (const r of rows) if (r.kind === "care") touched.set((r as GardenRow<Care>).parent, Math.max(touched.get((r as GardenRow<Care>).parent) ?? 0, r.createdAt));
  const targets = [
    ...lots.map((l) => ({ value: l.id, label: [plantName(l), placePath(rows, l.parent)].filter(Boolean).join(" · ") })),
    ...places.map((p) => ({ value: p.id, label: placePath(rows, p.id) })),
  ].sort((a, b) => (touched.get(b.value) ?? 0) - (touched.get(a.value) ?? 0) || a.label.localeCompare(b.label));
  const choices = CHOICES.filter(
    (c) =>
      (ui.manage || c === "water" || c === "photo") &&
      (c === "sow" || targets.some((target) => actionsFor(rows, target.value).includes(c))),
  );
  const [choice, setChoice] = useState<Choice>(targets.length === 0 || !choices.includes("water") ? choices[0] ?? "sow" : "water");
  const allowed = choice === "sow" ? [] : targets.filter((target) => actionsFor(rows, target.value).includes(choice));
  const [picked, setPicked] = useState<string | undefined>(parent);
  const where = allowed.some((a) => a.value === picked) ? picked : allowed[0]?.value;

  function go() {
    if (choice === "sow") {
      const place = rows.find((r) => r.id === where || r.id === picked);
      ui.addPlant(place?.kind === "bed" ? { placeId: place.id } : place?.kind === "lot" ? { placeId: place.parent } : undefined);
      return;
    }
    if (!where) return;
    if (choice === "water") {
      close();
      ui.water(where);
      return;
    }
    ui.record(choice, where);
  }

  return (
    <Modal
      open
      title={t("garden.log.title")}
      okText={t(choice === "water" ? "garden.save" : "garden.log.next")}
      cancelText={t("garden.cancel")}
      okButtonProps={{ disabled: choice === "sow" ? !ui.manage : !where }}
      onCancel={close}
      onOk={go}
    >
      <Flex vertical gap={token.margin}>
        <Flex vertical gap={token.marginXS}>
          <Typography.Text strong>{t("garden.log.what")}</Typography.Text>
          <FilterChips
            label={t("garden.log.what")}
            value={choice}
            onChange={setChoice}
            options={choices.map((value) => {
              const Icon = value === "sow" ? Sprout : ACTION_META[value].icon;
              return {
                value,
                label: t(`garden.log.${value}`),
                color: value === "sow" ? "green" : ACTION_META[value].color,
                icon: <Icon aria-hidden />,
              };
            })}
          />
        </Flex>
        {choice !== "sow" && (
          <Flex vertical gap={token.marginXS}>
            <Typography.Text strong>{t("garden.log.where")}</Typography.Text>
            <Select
              showSearch
              optionFilterProp="label"
              aria-label={t("garden.log.where")}
              value={where}
              onChange={setPicked}
              options={allowed}
              notFoundContent={t("garden.log.nothing")}
            />
          </Flex>
        )}
        {choice === "sow" && <Typography.Text type="secondary">{t("garden.log.sowHint")}</Typography.Text>}
      </Flex>
    </Modal>
  );
}
