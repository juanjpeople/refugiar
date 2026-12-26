"use client";

import { Button, Card, Flex, Image, Popconfirm, Tag, Typography, theme } from "antd";
import { History, ImageUp, Pencil, Trash2 } from "lucide-react";
import { useState } from "react";
import { EmptyState, FilterChips, IconTile } from "@/components/ui";
import { useEnsurePhoto, useObjectUrl, usePhotos } from "@/features/media/hooks";
import { useI18n } from "@/i18n";
import { useCurrentUser, useMembersStore } from "@/lib/auth/session";
import { getSyncLink } from "@/lib/sync/middleware";
import { formatReadableDose, harvestDate, type Action, type Care, type GardenRow } from "../domain";
import { removeCare } from "../service";
import { ACTION_META, useGardenUI } from "./shared";

type Filter = "all" | "water" | "apply" | "mow" | "pick" | "photo" | "other";
const MAIN: Action[] = ["water", "apply", "mow", "pick", "photo"];

function JournalPhoto({ id, eventId }: { id: string; eventId: string }) {
  const { t } = useI18n();
  const [open, setOpen] = useState(false);
  const photo = usePhotos("garden", eventId)?.find((row) => row.id === id);
  useEnsurePhoto(photo, "thumb");
  useEnsurePhoto(open ? photo : undefined, "blob");
  const thumb = useObjectUrl(photo?.thumb, id + ":thumb");
  const full = useObjectUrl(photo?.blob, id + ":full");
  const { token } = theme.useToken();
  return (
    <Flex vertical align="start" gap={token.marginXXS}>
      <Image
        src={thumb ?? undefined}
        width={token.controlHeightLG * 3}
        height={Math.round(token.controlHeightLG * 2.25)}
        alt={t("garden.photos")}
        style={{
          objectFit: "cover",
          borderRadius: token.borderRadiusLG,
          border: `${token.lineWidth}px solid ${token.colorBorderSecondary}`,
          display: "block",
        }}
        preview={{ src: full ?? thumb ?? undefined, open, onOpenChange: setOpen }}
      />
      {photo && !photo.uploaded && getSyncLink() && (
        <Typography.Text type="secondary">{t("garden.photoPending")}</Typography.Text>
      )}
    </Flex>
  );
}

/**
 * Bitácora de un lugar o una planta: filtros, cada registro con quién y cuándo, y corrección. Con
 * `onCover`, cada foto se puede elegir como portada de la ficha; `cover` marca la que está.
 */
export function Journal({ entries, cover, onCover }: { entries: GardenRow<Care>[]; cover?: string; onCover?: (photoId: string) => void }) {
  const { t, locale } = useI18n();
  const { token } = theme.useToken();
  const ui = useGardenUI();
  const actor = useCurrentUser();
  const members = useMembersStore((s) => s.members);
  const [filter, setFilter] = useState<Filter>("all");
  const [limit, setLimit] = useState(20);
  const fmtDate = (date: string) => new Date(date + "T12:00:00").toLocaleDateString(locale);
  const placeName = (id?: string) => {
    const row = ui.rows.find((r) => r.id === id);
    return row?.kind === "bed" ? row.name : "";
  };
  // Solo los filtros de lo que hay en esta bitácora: sin cortes de pasto, no hay chip de pasto.
  const all: { value: Filter; label: string; color?: "blue" | "gold" | "green" }[] = [
    { value: "all", label: t("garden.filterAll") },
    { value: "water", label: t("garden.filterWater"), color: "blue" },
    { value: "apply", label: t("garden.filterApply"), color: "gold" },
    { value: "mow", label: t("garden.filterMow"), color: "green" },
    { value: "pick", label: t("garden.filterPick"), color: "green" },
    { value: "photo", label: t("garden.filterPhoto") },
    { value: "other", label: t("garden.filterOther") },
  ];
  const chips = all.filter(
    (chip) => chip.value === "all" || entries.some((e) => (chip.value === "other" ? !MAIN.includes(e.action) : e.action === chip.value)),
  );
  const visible = entries.filter((e) =>
    filter === "all" ? true : filter === "other" ? !MAIN.includes(e.action) : e.action === filter,
  );

  return (
    <Flex vertical gap={token.marginSM}>
      {chips.length > 2 && (
        <FilterChips
          label={t("garden.care")}
          value={filter}
          onChange={(value) => {
            setFilter(value);
            setLimit(20);
          }}
          options={chips}
        />
      )}
      {visible.length === 0 ? (
        <Card size="small">
          <EmptyState icon={History} title={t("garden.emptyCare")} />
        </Card>
      ) : (
        visible.slice(0, limit).map((entry) => {
          const meta = ACTION_META[entry.action] ?? ACTION_META.note;
          return (
            <Card key={entry.id} size="small">
              <Flex vertical gap={token.marginXS}>
                <Flex justify="space-between" align="flex-start" gap={token.marginXS}>
                  <Flex align="center" gap={token.marginSM} style={{ minWidth: 0 }}>
                    <IconTile icon={meta.icon} color={meta.color} size={token.controlHeight} />
                    <Flex vertical style={{ minWidth: 0 }}>
                      <Typography.Text strong>{t(`garden.${entry.action}`)}</Typography.Text>
                      <Typography.Text type="secondary">
                        {fmtDate(entry.date)} · {members?.find((m) => m.id === entry.createdBy)?.name}
                      </Typography.Text>
                    </Flex>
                  </Flex>
                  {ui.manage && (
                    <Flex gap={token.marginXXS}>
                      {entry.action !== "move" && (
                        <Button
                          type="text"
                          icon={<Pencil />}
                          aria-label={t("garden.editEntry")}
                          onClick={() => ui.record(entry.action, entry.parent, { id: entry.id })}
                        />
                      )}
                      <Popconfirm title={t("garden.confirm")} onConfirm={() => ui.run(() => removeCare(actor, entry.id))}>
                        <Button type="text" icon={<Trash2 />} aria-label={t("garden.remove")} />
                      </Popconfirm>
                    </Flex>
                  )}
                </Flex>
                {entry.action === "move" && (
                  <Typography.Text>
                    {entry.fromPlace && entry.toPlace
                      ? t("garden.moveFromTo", { from: placeName(entry.fromPlace), to: placeName(entry.toPlace) })
                      : entry.toPlace
                        ? t("garden.moveInto", { to: placeName(entry.toPlace) })
                        : t("garden.moveOutOf", { from: placeName(entry.fromPlace) })}
                  </Typography.Text>
                )}
                {entry.volumeLiters != null && (
                  <Typography.Text>
                    {t("garden.volumeLiters")}: {entry.volumeLiters} L
                  </Typography.Text>
                )}
                {entry.cutHeightCm != null && (
                  <Typography.Text>{t("garden.cutHeightLabel", { cm: entry.cutHeightCm })}</Typography.Text>
                )}
                {entry.measurements?.map((m) => (
                  <Typography.Text key={m.fieldId}>
                    {m.name} · {m.value} {m.unit}
                  </Typography.Text>
                ))}
                {entry.note && <Typography.Text>{entry.note}</Typography.Text>}
                {entry.action === "apply" && (
                  <Typography.Text>
                    {[
                      entry.product,
                      entry.unit && entry.basis && entry.rate
                        ? `${formatReadableDose(entry.rate, entry.basis, entry.unit, locale)} (${entry.rate} ${entry.unit} × ${entry.basis} ${entry.unit.split("/")[1]})`
                        : entry.dose,
                      (entry.waitDays ?? 0) > 0
                        ? t("garden.firstHarvest", { date: fmtDate(harvestDate(entry.date, entry.waitDays ?? 0)) })
                        : t("garden.noWaitDays"),
                    ]
                      .filter(Boolean)
                      .join(" · ")}
                  </Typography.Text>
                )}
                {entry.action === "pick" && (
                  <Typography.Text>
                    {[entry.grams && `${entry.grams} g`, entry.units && `${entry.units} ${t("garden.units")}`]
                      .filter(Boolean)
                      .join(" · ")}
                  </Typography.Text>
                )}
                {entry.action === "taste" && (
                  <Typography.Text>{[entry.flavor, entry.texture, entry.aroma].filter(Boolean).join(" · ")}</Typography.Text>
                )}
                {entry.photoId && (
                  <Flex align="end" gap={token.marginSM} wrap>
                    <JournalPhoto eventId={entry.id} id={entry.photoId} />
                    {entry.photoId === cover ? (
                      <Tag color="green">{t("garden.isCover")}</Tag>
                    ) : (
                      ui.manage &&
                      onCover && (
                        <Button size="small" icon={<ImageUp />} onClick={() => onCover(entry.photoId!)}>
                          {t("garden.useAsCover")}
                        </Button>
                      )
                    )}
                  </Flex>
                )}
              </Flex>
            </Card>
          );
        })
      )}
      {visible.length > limit && <Button onClick={() => setLimit(limit + 20)}>{t("garden.next")}</Button>}
    </Flex>
  );
}
