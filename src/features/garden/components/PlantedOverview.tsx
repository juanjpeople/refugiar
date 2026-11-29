"use client";

import { Button, Card, Col, Flex, Input, Row, Tag, Typography, theme } from "antd";
import dayjs from "dayjs";
import { ArrowRight, Sprout } from "lucide-react";
import { useState } from "react";
import { EmptyState, FilterChips, SectionHeader } from "@/components/ui";
import { Stagger } from "@/components/motion";
import { useI18n } from "@/i18n";
import { harvestDate, type Bed, type Care, type GardenRow, type Lot } from "../domain";

type PlantedFilter = "active" | "early" | "carencia" | "finished" | "all";

export function PlantedOverview({
  rows,
  onSelectLot,
}: {
  rows: GardenRow[];
  onSelectLot: (bedId: string, lotId: string) => void;
}) {
  const { t, locale } = useI18n();
  const { token } = theme.useToken();
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<PlantedFilter>("active");

  const today = dayjs().format("YYYY-MM-DD");
  const beds = rows.filter((r): r is GardenRow<Bed> => r.kind === "bed");
  const lots = rows
    .filter((r): r is GardenRow<Lot> => r.kind === "lot")
    .sort((a, b) => b.date.localeCompare(a.date) || b.createdAt - a.createdAt);
  const cares = rows.filter((r): r is GardenRow<Care> => r.kind === "care");

  const fmtDate = (date: string) => new Date(date + "T12:00:00").toLocaleDateString(locale);
  const q = query.trim().toLocaleLowerCase();

  function activeCarenciaUntil(lot: GardenRow<Lot>) {
    return cares
      .filter(
        (e) =>
          e.action === "apply" &&
          e.date <= today &&
          (e.parent === lot.id || e.affectedLots?.includes(lot.id)),
      )
      .map((e) => harvestDate(e.date, e.waitDays ?? 0))
      .filter((d) => d > today)
      .sort()
      .at(-1);
  }

  const filtered = lots.filter((lot) => {
    const bed = beds.find((b) => b.id === lot.parent);
    const withheldUntil = activeCarenciaUntil(lot);
    if (filter === "active" && lot.stage === "finished") return false;
    if (
      filter === "early" &&
      (lot.stage === "finished" ||
        (!["seed", "germination", "seedling"].includes(lot.stage) && Boolean(lot.transplant)))
    )
      return false;
    if (filter === "carencia" && !withheldUntil) return false;
    if (filter === "finished" && lot.stage !== "finished") return false;
    if (!q) return true;
    const text = [lot.species, lot.variety, bed?.name, lot.notes].filter(Boolean).join(" ").toLocaleLowerCase();
    return text.includes(q);
  });

  const sectorLabelKey = (areaType?: Bed["areaType"]) =>
    areaType === "lawn"
      ? "garden.sectorLawn"
      : areaType === "pot"
        ? "garden.sectorPot"
        : areaType === "orchard"
          ? "garden.sectorOrchard"
          : "garden.sectorBed";

  return (
    <Flex vertical gap={token.margin}>
      <SectionHeader
        icon={Sprout}
        color="green"
        title={t("garden.plantedTitle")}
        description={t("garden.plantedDescription")}
      />
      <Input.Search
        allowClear
        aria-label={t("garden.plantedSearch")}
        placeholder={t("garden.plantedSearch")}
        value={query}
        onChange={(e) => setQuery(e.target.value)}
      />
      <FilterChips
        label={t("garden.plantedTab")}
        value={filter}
        onChange={setFilter}
        options={[
          { value: "active", label: t("garden.plantedFilterActive") },
          { value: "early", label: t("garden.plantedFilterEarly") },
          { value: "carencia", label: t("garden.plantedFilterCarencia"), color: "gold" },
          { value: "finished", label: t("garden.plantedFilterFinished") },
          { value: "all", label: t("garden.plantedFilterAll") },
        ]}
      />
      {filtered.length === 0 ? (
        <Card>
          <EmptyState icon={Sprout} title={t("garden.plantedEmpty")} />
        </Card>
      ) : (
        <Stagger>
          <Row gutter={[token.marginSM, token.marginSM]}>
            {filtered.map((lot) => {
              const bed = beds.find((b) => b.id === lot.parent);
              const withheldUntil = activeCarenciaUntil(lot);
              const expected = harvestDate(lot.date, lot.days);
              const daysRemaining = dayjs(expected).diff(dayjs(today), "day");
              return (
                <Col xs={24} md={12} key={lot.id}>
                  <Card
                    size="small"
                    title={[lot.species, lot.variety].filter(Boolean).join(" · ")}
                    extra={
                      <Button
                        type="link"
                        icon={<ArrowRight />}
                        onClick={() => onSelectLot(lot.parent, lot.id)}
                      >
                        {t("garden.goToLot")}
                      </Button>
                    }
                  >
                    <Flex vertical gap={token.marginXS}>
                      <Flex wrap gap={token.marginXXS}>
                        {bed && (
                          <Tag color="green">
                            {bed.name} · {t(sectorLabelKey(bed.areaType))}
                          </Tag>
                        )}
                        <Tag color={lot.stage === "finished" ? "default" : "blue"}>
                          {t(`garden.${lot.stage}`)}
                        </Tag>
                        <Tag>{t(`garden.${lot.group}`)}</Tag>
                        {lot.propagation && <Tag>{t(`garden.${lot.propagation}`)}</Tag>}
                        {lot.plantCount && (
                          <Tag>{t("garden.plantsCountLabel", { n: lot.plantCount })}</Tag>
                        )}
                        {withheldUntil && (
                          <Tag color="warning">
                            {t("garden.firstHarvest", { date: fmtDate(withheldUntil) })}
                          </Tag>
                        )}
                      </Flex>
                      <Typography.Text type="secondary">
                        {t("garden.sownOn", { date: fmtDate(lot.date) })} ·{" "}
                        {lot.transplant
                          ? t("garden.transplantOn", { date: fmtDate(lot.transplant) })
                          : t("garden.noTransplant")}
                      </Typography.Text>
                      {lot.stage !== "finished" && (
                        <Typography.Text>
                          {t("garden.expected", { date: fmtDate(expected) })} ·{" "}
                          {daysRemaining > 0
                            ? t("garden.daysLeft", { n: daysRemaining })
                            : t("garden.readyToHarvest")}
                        </Typography.Text>
                      )}
                      {lot.notes && (
                        <Typography.Text type="secondary" ellipsis>
                          {lot.notes}
                        </Typography.Text>
                      )}
                    </Flex>
                  </Card>
                </Col>
              );
            })}
          </Row>
        </Stagger>
      )}
    </Flex>
  );
}
