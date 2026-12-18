"use client";
import { Card, Flex, Select, Tag, Typography, theme } from "antd";
import { Scale } from "lucide-react";
import { useState } from "react";
import { EmptyState, SectionHeader } from "@/components/ui";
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
  const visible = crops.filter((c) => !filter || c.species === filter);

  return (
    <Flex vertical gap={token.margin}>
      <SectionHeader icon={Scale} color="green" title={t("garden.compare")} />
      {species.length > 0 && (
        <Select
          allowClear
          placeholder={t("garden.species")}
          value={filter}
          onChange={setFilter}
          options={species.map((value) => ({ value, label: value }))}
        />
      )}
      {visible.length === 0 ? (
        <Card>
          <EmptyState icon={Scale} title={t("garden.emptyCompare")} />
        </Card>
      ) : (
        visible.map((c) => {
          const records = events.filter((e) => e.parent === c.id || e.affectedLots?.includes(c.id));
          const cuts = records.filter((e) => e.action === "pick");
          const tastes = records.filter((e) => e.action === "taste");
          const grams = cuts.reduce((s, e) => s + (e.grams ?? 0), 0);
          const bed = rows.find((b) => b.kind === "bed" && b.id === c.parent);
          return (
            <Card key={c.id} title={[c.species, c.variety].filter(Boolean).join(" · ")}>
              <Flex vertical gap={token.marginXS}>
                <Flex wrap gap={token.marginXXS}>
                  {bed?.kind === "bed" && <Tag color="green">{bed.name}</Tag>}
                  <Tag>{t(`garden.${c.group}`)}</Tag>
                  <Tag>
                    {t(`garden.${season(c.date)}`)} {c.date.slice(0, 4)}
                  </Tag>
                  {c.soil && <Tag>{c.soil}</Tag>}
                  <Tag color="blue">
                    {t("garden.sampleStats", { picks: cuts.length, tastes: tastes.length })}
                  </Tag>
                </Flex>
                <Typography.Text strong>
                  {/* Sin medidas no hay rendimiento por m²: solo lo cosechado. */}
                  {c.width > 0 && c.length > 0
                    ? t("garden.yield", {
                        g: grams,
                        u: cuts.reduce((n, e) => n + (e.units ?? 0), 0),
                        rate: ((grams * 10000) / (c.width * c.length)).toLocaleString(locale, {
                          maximumFractionDigits: 1,
                        }),
                      })
                    : t("garden.yieldNoArea", { g: grams, u: cuts.reduce((n, e) => n + (e.units ?? 0), 0) })}
                </Typography.Text>
                {records
                  .filter((e) => e.action === "apply")
                  .map((e) => (
                    <Typography.Text type="secondary" key={e.id}>
                      {e.date} · {e.product} · {e.dose}
                    </Typography.Text>
                  ))}
                {tastes.map((e) => (
                  <Typography.Paragraph key={e.id} style={{ margin: 0 }}>
                    <strong>{author(e.createdBy)}</strong> · {e.date} ·{" "}
                    {[e.flavor, e.texture, e.aroma, e.note].filter(Boolean).join(" · ")}
                  </Typography.Paragraph>
                ))}
              </Flex>
            </Card>
          );
        })
      )}
    </Flex>
  );
}
