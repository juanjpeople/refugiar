"use client";

import { Button, Flex, Modal, Select, Typography, theme } from "antd";
import { ArrowLeft, Fence, Plus, Sprout } from "lucide-react";
import { useState } from "react";
import { Reveal } from "@/components/motion";
import { ActionGrid } from "@/components/ui";
import { useT } from "@/i18n";
import { ancestors, careTargets, type Action, type GardenRow, type Lot } from "../domain";
import { ACTION_META, TASK_META, placeOptions, placePath, plantName, useGardenUI } from "./shared";

type Activity = Action | "sow";
const main: Activity[] = ["water", "sow", "apply", "pick", "prune", "move", "photo", "note"];
const more: Activity[] = ["mow", "pest", "thin", "taste"];

export function GardenActivity({ selected, start, close, saveWater, editGroup }: {
  selected: string[];
  start?: "water";
  close: () => void;
  saveWater: (ids: string[]) => void;
  editGroup: (action: Action, ids: string[]) => void;
}) {
  const ui = useGardenUI();
  const { rows, manage } = ui;
  const { token } = theme.useToken();
  const t = useT();
  const [action, choose] = useState<Activity | undefined>(start);
  const [ids, select] = useState(selected);
  const [expanded, expand] = useState(false);
  const places = placeOptions(rows);
  const [origin, setOrigin] = useState(selected.length === 1 ? selected[0] : undefined);
  const context = rows.find((r) => r.id === origin);
  const localPlace = context?.kind === "lot" ? context.parent : context?.id;
  const plants = rows.filter((r): r is GardenRow<Lot> => r.kind === "lot" && r.stage !== "finished");
  const picked = new Set(rows.flatMap((r) => r.kind === "care" && r.action === "pick" ? [r.parent] : []));
  const plantOptions = plants.map((r) => ({
    value: r.id, label: [plantName(r), placePath(rows, r.parent)].join(" · "),
  }));
  const plantOnly = action === "pick" || action === "move" || action === "taste";
  const multi = !plantOnly && action !== "photo";
  const options = action === "taste" ? plantOptions.filter((p) => picked.has(p.value))
    : plantOnly ? plantOptions : action === "mow" ? places : [...places, ...plantOptions];
  const valid = ids.filter((id) => options.some((o) => o.value === id));
  const targets = careTargets(rows, valid, false);
  const expandedTargets = action === "water" ? careTargets(rows, targets, true) : targets;
  const targetNames = options.filter((o) => expandedTargets.includes(o.value)).map((o) => o.label);
  const actions = (manage ? [...main, ...(expanded ? more : [])] : ["water", "photo"] as Activity[])
    .filter((key) => key === "taste" ? plants.some((p) => picked.has(p.id)) : key === "pick" || key === "move" ? plants.length > 0 : true);

  function begin(key: Activity) {
    if (key === "sow") {
      ui.addPlant({ placeId: localPlace });
      return;
    }
    if (context && (key === "photo" || (context.kind === "lot" &&
        (key === "move" || key === "pick" || (key === "taste" && picked.has(context.id)))))) {
      if (key === "move") ui.move(context.id);
      else ui.record(key, context.id);
      return;
    }
    if (context?.kind === "bed" && (key === "pick" || key === "move" || key === "taste")) {
      const inside = plants.filter((p) => (key !== "taste" || picked.has(p.id)) &&
        (p.parent === context.id || ancestors(rows, p.parent).some((a) => a.id === context.id)));
      select(inside.length === 1 ? [inside[0].id] : []);
    } else if (key === "mow" && localPlace) select([localPlace]);
    else select(origin ? [origin] : selected.length > 1 && key === "water" ? selected : []);
    choose(key);
  }

  function proceed() {
    if (!action || action === "sow" || !targets.length) return;
    if (action === "water") saveWater(targets);
    else if (action === "move") ui.move(targets[0]);
    else if (multi && targets.length > 1) editGroup(action, targets);
    else ui.record(action, targets[0]);
  }

  return (
    <Modal open title={!places.length ? t("garden.add") : action ? t(`garden.did.${action}`) : t("garden.didTitle")} onCancel={close}
      footer={action ? undefined : null} okText={t(action === "water" ? "garden.save" : "garden.nextStep")}
      cancelText={t("garden.cancel")} okButtonProps={{ disabled: !targets.length }} onOk={proceed}>
      <Reveal key={action ?? "actions"}>
        <Flex vertical gap={token.marginSM}>
          {!places.length ? (
            <ActionGrid items={[
              { key: "sow", label: t("garden.newSow"), icon: Sprout, color: "green" },
              { key: "grown", label: t("garden.alreadyPlant"), icon: Sprout, color: "lime" },
              { key: "space", label: t("garden.addSpace"), icon: Fence, color: "gold" },
            ]} onChoose={(key) => key === "space" ? ui.addPlace() : ui.addPlant({ grown: key === "grown" })} />
          ) : action ? (
            <>
              <Flex align="center" gap={token.marginXS}>
                <Button type="text" icon={<ArrowLeft />} onClick={() => choose(undefined)}>{t("garden.didTitle")}</Button>
              </Flex>
              <Typography.Text strong>{t("garden.targets")}</Typography.Text>
              <Select
                aria-label={t("garden.targets")}
                mode={multi ? "multiple" : undefined}
                showSearch
                optionFilterProp="label"
                allowClear
                placeholder={t(multi ? "garden.selectMany" : "garden.targets")}
                value={multi ? valid : valid[0]}
                onChange={(v: string | string[] | undefined) => select(Array.isArray(v) ? v : v ? [v] : [])}
                options={options}
                style={{ width: "100%" }}
              />
              {(expandedTargets.length !== valid.length || expandedTargets.some((id) => !valid.includes(id))) && (
                <Typography.Text type="secondary">{targetNames.join(" · ")}</Typography.Text>
              )}
              {action === "water" && (
                <>
                  <Typography.Text type="secondary">{t("garden.wholeSpace")}</Typography.Text>
                  {manage && <Button disabled={!targets.length} onClick={() => editGroup("water", expandedTargets)}>
                    {t("garden.waterDetails")}
                  </Button>}
                </>
              )}
            </>
          ) : (
            <>
              {selected.length === 1 && (
                <Select value={origin} onChange={setOrigin} options={[...places, ...plantOptions]}
                  aria-label={t("garden.targets")} showSearch optionFilterProp="label" />

              )}
              <ActionGrid items={actions.map((key) => ({
                key, ...(key === "sow" ? TASK_META.sow : ACTION_META[key]), label: t(`garden.did.${key}`),
              }))} onChoose={begin} />
              {manage && !expanded && <Button type="text" onClick={() => expand(true)}>{t("garden.moreActions")}</Button>}
              {manage && (
                <Flex wrap gap={token.marginXS}>
                  <Button icon={<Plus />} onClick={() => ui.addPlant({ grown: true, placeId: localPlace })}>
                    {t("garden.alreadyPlant")}
                  </Button>
                  <Button icon={<Plus />} onClick={() => ui.addPlace({ within: context?.kind === "bed" ? context.id : undefined })}>
                    {t("garden.addSpace")}
                  </Button>
                </Flex>
              )}
            </>
          )}
        </Flex>
      </Reveal>
    </Modal>
  );
}
