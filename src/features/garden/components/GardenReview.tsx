"use client";
import { Card, Flex, Select, Typography, theme } from "antd";
import { useState } from "react";
import { useI18n } from "@/i18n";
import type { GardenRow } from "../domain";
import { season } from "../reference";

export function GardenReview({ rows, author }: { rows: GardenRow[]; author: (id: string) => string }) {
  const { t, locale } = useI18n();
  const { token } = theme.useToken();
  const [filter, setFilter] = useState<string>();
  const crops = rows.filter((r) => r.kind === "lot").sort((a, b) => b.date.localeCompare(a.date));
  const events = rows.filter((r) => r.kind === "care");
  const species = [...new Set(crops.map((c) => c.species))];
  return (
    <Flex vertical gap={token.margin}>
      <Select
        allowClear
        placeholder={t("garden.species")}
        value={filter}
        onChange={setFilter}
        options={species.map((value) => ({ value, label: value }))}
      />
      {crops
        .filter((c) => !filter || c.species === filter)
        .map((c) => {
          const records = events.filter((e) => e.parent === c.id || e.affectedLots?.includes(c.id));
          const cuts = records.filter((e) => e.action === "pick");
          const grams = cuts.reduce((s, e) => s + (e.grams ?? 0), 0);
          const bed = rows.find((b) => b.kind === "bed" && b.id === c.parent);
          return (
            <Card key={c.id} title={[c.species, c.variety].filter(Boolean).join(" · ")}>
              <p>
                {bed?.kind === "bed" ? bed.name : ""} · {t(`garden.${c.group}`)} ·{" "}
                {t(`garden.${season(c.date)}`)} {c.date.slice(0, 4)} · {c.soil}
              </p>
              <p>
                {t("garden.yield", {
                  g: grams,
                  u: cuts.reduce((n, e) => n + (e.units ?? 0), 0),
                  rate: ((grams * 10000) / (c.width * c.length)).toLocaleString(locale, {
                    maximumFractionDigits: 1,
                  }),
                })}
              </p>
              {records
                .filter((e) => e.action === "apply")
                .map((e) => (
                  <p key={e.id}>
                    {e.date} · {e.product} · {e.dose}
                  </p>
                ))}
              {records
                .filter((e) => e.action === "taste")
                .map((e) => (
                  <Typography.Paragraph key={e.id}>
                    <strong>{author(e.createdBy)}</strong> · {e.date} ·{" "}
                    {[e.flavor, e.texture, e.aroma, e.note].filter(Boolean).join(" · ")}
                  </Typography.Paragraph>
                ))}
            </Card>
          );
        })}
    </Flex>
  );
}
