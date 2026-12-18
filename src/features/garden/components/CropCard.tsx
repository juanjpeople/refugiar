"use client";

import { Button, Flex, Modal, Tag, Typography, theme } from "antd";
import { Repeat, Sprout } from "lucide-react";
import { SeasonBar, type SeasonSegment } from "@/components/ui";
import { useI18n } from "@/i18n";
import type { Locale } from "@/i18n/config";
import type { Translator } from "@/i18n/translate";
import { cropName, cropWindows, successionDays, type Crop, type Windows } from "../crops";
import { planner } from "../reference";

export function seasonSegments(
  windows: Windows,
  t: Translator,
): SeasonSegment[] {
  return [
    {
      key: "nursery",
      label: t("garden.kindNursery"),
      months: windows.nursery ?? [],
      color: "gold",
    },
    {
      key: "transplant",
      label: t("garden.kindTransplant"),
      months: windows.transplant ?? [],
      color: "blue",
    },
    {
      key: "direct",
      label: t("garden.kindDirect"),
      months: windows.direct ?? [],
      color: "green",
    },
  ];
}

/** Datos de la guía de un cultivo: calendario, distancias, asociaciones y consejos. */
export function CropFacts({
  crop,
  region,
  compact,
}: {
  crop: Crop;
  region: string;
  compact?: boolean;
}) {
  const { t, locale } = useI18n();
  const { token } = theme.useToken();
  const lang = locale as Locale;
  const { windows } = cropWindows(crop, region);
  const names = (ids: string[]) => ids.map((id) => cropName(id, lang));
  return (
    <Flex vertical gap={token.marginSM}>
      <Flex wrap gap={token.marginXXS}>
        <Tag color={crop.season === "warm" ? "orange" : "cyan"}>
          {t(
            crop.season === "warm" ? "garden.seasonWarm" : "garden.seasonCool",
          )}
        </Tag>
        <Tag>
          {t("garden.familyLabel")}: {t(`garden.families.${crop.family}`)}
        </Tag>
        <Tag>
          {t(crop.sun === "full" ? "garden.sunFull" : "garden.sunPartial")}
        </Tag>
      </Flex>
      {!compact && (
        <SeasonBar
          label={t("garden.yearView")}
          current={new Date().getMonth() + 1}
          segments={seasonSegments(windows, t)}
        />
      )}
      <Flex vertical gap={token.marginXXS}>
        <Typography.Text>
          {t("garden.daysToHarvest", { n: crop.days })}
        </Typography.Text>
        {crop.nurseryDays && crop.windows.nursery && (
          <Typography.Text>
            {t("garden.nurseryFor", { n: crop.nurseryDays })}
          </Typography.Text>
        )}
        <Typography.Text>{t("garden.spacing", crop.spacing)}</Typography.Text>
        <Typography.Text>
          {crop.depth > 0
            ? t("garden.depth", { cm: crop.depth.toLocaleString(locale) })
            : t("garden.depthSurface")}
        </Typography.Text>
        {!compact && crop.seedYears && (
          <Typography.Text type="secondary">
            {t("garden.seedYears", { n: crop.seedYears })}
          </Typography.Text>
        )}
      </Flex>
      {crop.companions.length > 0 && (
        <Flex wrap gap={token.marginXXS} align="center">
          <Typography.Text type="secondary">
            {t("garden.companions")}
          </Typography.Text>
          {names(crop.companions).map((n) => (
            <Tag key={n} color="success">
              {n}
            </Tag>
          ))}
        </Flex>
      )}
      {crop.avoid.length > 0 && (
        <Flex wrap gap={token.marginXXS} align="center">
          <Typography.Text type="secondary">
            {t("garden.avoid")}
          </Typography.Text>
          {names(crop.avoid).map((n) => (
            <Tag key={n} color="warning">
              {n}
            </Tag>
          ))}
        </Flex>
      )}
      {crop.kitchen && (
        <Flex vertical gap={token.marginXXS}>
          <Typography.Text strong>
            {t("garden.inKitchen")}: {t(`garden.${crop.kitchen}Title`)}
          </Typography.Text>
          {!compact && (
            <Typography.Text>{t(`garden.${crop.kitchen}Body`)}</Typography.Text>
          )}
        </Flex>
      )}
      <Flex vertical gap={token.marginXXS}>
        <Typography.Text strong>{t("garden.tips")}</Typography.Text>
        <ul style={{ margin: 0, paddingInlineStart: token.paddingLG }}>
          {crop.tips.map((tip) => (
            <li key={tip.es}>
              <Typography.Text>{tip[lang]}</Typography.Text>
            </li>
          ))}
        </ul>
      </Flex>
      <Typography.Text type="secondary">
        {t("garden.cropSource")}{" "}
        <Typography.Link href={planner} target="_blank" rel="noreferrer">
          {t("garden.source")}
        </Typography.Link>
      </Typography.Text>
    </Flex>
  );
}

/**
 * Ficha completa de un cultivo. Con `onSow`, suma "Sembrar" y, si la guía sugiere tandas,
 * "Siembra continua".
 */
export function CropSheet({
  crop,
  region,
  close,
  onSow,
}: {
  crop?: Crop;
  region: string;
  close: () => void;
  onSow?: (crop: Crop, continuous: boolean) => void;
}) {
  const { t, locale } = useI18n();
  const { token } = theme.useToken();
  const name = crop?.name[locale as Locale] ?? "";
  return (
    <Modal open={Boolean(crop)} title={name} footer={null} onCancel={close}>
      {crop && (
        <Flex vertical gap={token.margin}>
          <CropFacts crop={crop} region={region} />
          {onSow && (
            <Flex wrap gap={token.marginXS}>
              <Button type="primary" icon={<Sprout />} onClick={() => onSow(crop, false)}>
                {t("garden.sowCrop", { crop: name })}
              </Button>
              {successionDays(crop) && (
                <Button icon={<Repeat />} onClick={() => onSow(crop, true)}>
                  {t("garden.sowContinuous")}
                </Button>
              )}
            </Flex>
          )}
        </Flex>
      )}
    </Modal>
  );
}
