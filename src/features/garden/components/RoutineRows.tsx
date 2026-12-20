"use client";

import { Button, Card, Dropdown, Typography, theme } from "antd";
import dayjs from "dayjs";
import { AnimatePresence } from "framer-motion";
import { Check, EllipsisVertical } from "lucide-react";
import { DueTag, ListRow } from "@/components/ui";
import { useI18n } from "@/i18n";
import { coverEntry, type GardenRow, type Product, type Routine } from "../domain";
import { nextDue } from "../schedule";
import { GardenThumb, monthsLabel, TASK_META, targetName, useGardenUI } from "./shared";

/** Título de una rutina: la tarea y, si hace falta, qué se siembra o el nombre propio. */
export function useRoutineTitle() {
  const { t } = useI18n();
  return (routine: Routine) =>
    routine.task === "other"
      ? routine.label || t(TASK_META.other.label)
      : routine.task === "sow" && routine.species
        ? `${t(TASK_META.sow.label)} · ${routine.species}`
        : t(TASK_META[routine.task].label);
}

/**
 * Rutinas en filas, ordenadas por cuándo tocan: "Hecho" las anota en un toque y el menú las
 * pospone. Con `showTarget`, cada fila dice dónde es y abre esa ficha.
 */
export function RoutineRows({
  routines,
  showTarget = false,
  today = dayjs().format("YYYY-MM-DD"),
}: {
  routines: GardenRow<Routine>[];
  showTarget?: boolean;
  today?: string;
}) {
  const { t, locale } = useI18n();
  const { token } = theme.useToken();
  const ui = useGardenUI();
  const title = useRoutineTitle();
  const fmt = (date: string) =>
    new Date(date + "T12:00:00").toLocaleDateString(locale, { day: "numeric", month: "short" });
  const sorted = routines
    .map((routine) => ({ routine, due: nextDue(routine, ui.rows, today) }))
    .sort((a, b) => a.due.due.localeCompare(b.due.due));

  return (
    <Card styles={{ body: { padding: 0 } }}>
      <AnimatePresence initial={false}>
        {sorted.map(({ routine, due }, index) => {
          const meta = TASK_META[routine.task];
          const product = ui.rows.find(
            (r): r is GardenRow<Product> => r.kind === "product" && r.id === routine.productId,
          );
          // Un ayudante solo riega plantas y lugares; lo demás lo anota un adulto.
          const canDo = ui.manage || (ui.helper && routine.task === "water");
          const season = monthsLabel(routine.months, locale, (from, to) => t("garden.monthsRange", { from, to }));
          const photo = showTarget ? coverEntry(ui.rows, routine.parent) : undefined;
          return (
            <ListRow
              key={routine.id}
              index={index}
              divider={index < sorted.length - 1}
              leading={
                <GardenThumb
                  photoId={photo?.photoId}
                  alt={targetName(ui.rows, routine.parent) || title(routine)}
                  icon={meta.icon}
                  color={meta.color}
                  size={token.controlHeightLG}
                />
              }
              title={title(routine)}
              onOpen={
                showTarget
                  ? () => ui.openDetail(routine.parent)
                  : ui.manage
                    ? () => ui.editRoutine(routine.id)
                    : undefined
              }
              meta={
                <>
                  <DueTag inDays={due.inDays} />
                  {showTarget && <Typography.Text type="secondary">{targetName(ui.rows, routine.parent)}</Typography.Text>}
                  <Typography.Text type="secondary">
                    {[t("garden.every", { count: routine.every }), season].filter(Boolean).join(" · ")}
                  </Typography.Text>
                  {product && <Typography.Text type="secondary">{product.name}</Typography.Text>}
                  <Typography.Text type="secondary">
                    {due.last ? t("garden.routineLast", { date: fmt(due.last) }) : t("garden.routineNever")}
                  </Typography.Text>
                </>
              }
              trailing={
                canDo && (
                  <>
                    <Button type={due.inDays <= 0 ? "primary" : "default"} icon={<Check />} onClick={() => ui.done(routine)}>
                      {t("garden.done")}
                    </Button>
                    {ui.manage && (
                      <Dropdown
                        trigger={["click"]}
                        menu={{
                          items: [
                            { key: "1", label: t("garden.snooze1") },
                            { key: "3", label: t("garden.snooze3") },
                            { key: "7", label: t("garden.snooze7") },
                            { type: "divider" },
                            { key: "edit", label: t("garden.routineEdit") },
                          ],
                          onClick: ({ key }) =>
                            key === "edit" ? ui.editRoutine(routine.id) : ui.snooze(routine, Number(key)),
                        }}
                      >
                        <Button type="text" icon={<EllipsisVertical />} aria-label={t("garden.snooze")} />
                      </Dropdown>
                    )}
                  </>
                )
              }
            />
          );
        })}
      </AnimatePresence>
    </Card>
  );
}
