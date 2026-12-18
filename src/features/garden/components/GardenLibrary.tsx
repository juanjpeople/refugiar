"use client";
import {
  Button,
  Card,
  Collapse,
  Flex,
  Input,
  Typography,
  theme,
} from "antd";
import { BookOpen, Plus } from "lucide-react";
import { useState } from "react";
import { EmptyState, SectionHeader } from "@/components/ui";
import dayjs from "dayjs";
import { useI18n } from "@/i18n";
import type { MessageKey } from "@/i18n";
import type { Locale } from "@/i18n/config";
import { crops, findCrop, type Crop } from "../crops";
import { regions, type GardenArticle, type GardenRow } from "../domain";
import type { Editor } from "./RecordForm";
import { springGuide } from "../reference";
import { CropSheet } from "./CropCard";

const manual =
  "https://www.argentina.gob.ar/sites/default/files/2023/08/script-tmp-manual_de_cultivos_para_la_huerta_organica_familiar_-.pdf";
const urban =
  "https://www.argentina.gob.ar/sites/default/files/2023/08/inta_-_mi_casa-_mi_huerta.pdf";
const rosemarySource = "https://www.argentina.gob.ar/node/403566";
const compostSource =
  "https://www.argentina.gob.ar/noticias/compost-como-transformar-residuos-organicos-en-abono";

const guides = {
  tomatoGuide: manual,
  pepperGuide: manual,
  chardGuide: manual,
  squashGuide: manual,
  parsleyGuide: manual,
  basilGuide: manual,
  oreganoGuide: urban,
  rosemaryGuide: rosemarySource,
  chacra: springGuide,
  mixedBed: springGuide,
  balconyBin: compostSource,
  doubleBin: compostSource,
  heapBin: compostSource,
  lawnGuide: "https://extension.umn.edu/lawn-care/fertilizing-lawns",
  coffee: "https://extension.oregonstate.edu/es/node/219241/printable/print",
  ash: "https://hort.extension.wisc.edu/articles/using-wood-ash-in-the-home-garden/",
  compost:
    "https://www.argentina.gob.ar/sites/default/files/instructivo_para_la_produccion_de_compost_domiciliario.pdf",
  mulch:
    "https://www.argentina.gob.ar/noticias/como-disenar-la-huerta-para-evitar-estres-por-calor-o-salinidad",
  aphid:
    "https://extension.umn.edu/about/our-stories/news/yard-and-garden-news/how-to-spot-and-stop-late-summer-garden-pests",
  slug: "https://extension.umn.edu/garden-and-home/yard-and-garden/yard-and-garden-insects/slugs",
  mite: "https://extension.umn.edu/garden-and-home/yard-and-garden/yard-and-garden-insects/spider-mites",
} as const;
const shelves = {
  kitchenCrops: ["tomatoGuide", "pepperGuide", "chardGuide", "squashGuide"],
  kitchenHerbs: ["parsleyGuide", "basilGuide", "oreganoGuide", "rosemaryGuide"],
  companionCrops: ["chacra", "mixedBed"],
  compostBins: ["balconyBin", "doubleBin", "heapBin", "compost", "coffee"],
  gardenCare: ["lawnGuide", "ash", "mulch", "aphid", "slug", "mite"],
} as const satisfies Record<string, readonly (keyof typeof guides)[]>;

/** Composteras que pueden iniciar un preparado: lugar, materiales y días hasta la revisión. */
const bins: Partial<
  Record<
    keyof typeof guides,
    { place: MessageKey; ingredients: MessageKey; days: number }
  >
> = {
  balconyBin: {
    place: "garden.binPlaceBalcony",
    ingredients: "garden.balconyBinIngredients",
    days: 7,
  },
  doubleBin: {
    place: "garden.binPlacePatio",
    ingredients: "garden.doubleBinIngredients",
    days: 14,
  },
  heapBin: {
    place: "garden.binPlaceGarden",
    ingredients: "garden.heapBinIngredients",
    days: 14,
  },
  coffee: {
    place: "garden.binPlacePatio",
    ingredients: "garden.coffeeIngredients",
    days: 7,
  },
  compost: {
    place: "garden.binPlacePatio",
    ingredients: "garden.compostIngredients",
    days: 14,
  },
};

function Source({ url }: { url?: string }) {
  const { t } = useI18n();
  return url && /^https:\/\//i.test(url) ? (
    <Typography.Link href={url} target="_blank" rel="noreferrer">
      {t("garden.source")}
    </Typography.Link>
  ) : null;
}

export function GardenLibrary({
  rows,
  manage,
  edit,
}: {
  rows: GardenRow[];
  manage: boolean;
  edit: (mode: Editor, id?: string, prefill?: Record<string, unknown>) => void;
}) {
  const { t, locale } = useI18n();
  const { token } = theme.useToken();
  const [query, setQuery] = useState("");
  const [open, setOpen] = useState<Crop>();
  const lang = locale as Locale;
  const settings = rows.find((r) => r.kind === "settings");
  const region =
    (settings?.kind === "settings" && settings.region) || regions[0];
  const normalize = (value: string) =>
    value.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();
  const needle = normalize(query.trim());
  const matches = (value: string) => normalize(value).includes(needle);
  const personal = rows.filter(
    (r): r is GardenRow<GardenArticle> => r.kind === "article" && matches(r.name + " " + r.instructions),
  );
  const sections = (Object.keys(shelves) as (keyof typeof shelves)[])
    .map((shelf) => ({
      shelf,
      title: t(`garden.${shelf}`),
      entries: shelves[shelf].filter((k) =>
        matches([t(`garden.${shelf}`), t(`garden.${k}Title`), t(`garden.${k}Body`)].join(" ")),
      ),
    }))
    .filter(({ entries }) => entries.length > 0);
  // Con búsqueda, también aparecen los cultivos de la guía (calendario, distancias y consejos).
  const guideCrops = !needle
    ? []
    : crops.filter((c) => c === findCrop(query) || matches([c.name.es, c.name.en, ...c.aliases].join(" ")));
  const kitchenCrop = (k: string) => crops.find((c) => c.kitchen === k);
  const startPreparation = (k: keyof typeof guides) => {
    const bin = bins[k];
    const today = dayjs().format("YYYY-MM-DD");
    edit("preparation", undefined, {
      name: t(`garden.${k}Title`),
      ...(bin && {
        place: t(bin.place),
        ingredients: t(bin.ingredients),
        instructions: t(`garden.${k}Body`),
        date: today,
        inspectOn: dayjs().add(bin.days, "day").format("YYYY-MM-DD"),
        status: "started",
      }),
    });
  };

  return (
    <Flex vertical gap={token.margin}>
      <SectionHeader
        icon={BookOpen}
        color="green"
        title={t("garden.library")}
        extra={
          manage && (
            <Button icon={<Plus aria-hidden />} onClick={() => edit("article")}>
              {t("garden.articleTitle")}
            </Button>
          )
        }
      />
      <Input.Search
        allowClear
        aria-label={t("garden.guideFilter")}
        placeholder={t("garden.guideFilter")}
        value={query}
        onChange={(e) => setQuery(e.target.value)}
      />
      {!sections.length &&
        !personal.length &&
        !guideCrops.length && (
          <EmptyState icon={BookOpen} title={t("garden.noGuides")} />
        )}
      {sections.map(({ shelf, title, entries }) => (
        <Flex key={shelf} vertical gap={token.marginXS}>
          <Typography.Text strong>{title}</Typography.Text>
          <Collapse
            items={entries.map((k) => ({
              key: k,
              label: t(`garden.${k}Title`),
              children: (
                <Flex vertical gap={token.marginXS} align="start">
                  <Typography.Paragraph style={{ margin: 0 }}>
                    {t(`garden.${k}Body`)}
                  </Typography.Paragraph>
                  <Source url={guides[k]} />
                  {kitchenCrop(k) && (
                    <Button onClick={() => setOpen(kitchenCrop(k))}>
                      {t("garden.viewCrop")}
                    </Button>
                  )}
                  {manage && bins[k] && (
                    <Button onClick={() => startPreparation(k)}>
                      {t("garden.preparation")}
                    </Button>
                  )}
                </Flex>
              ),
            }))}
          />
        </Flex>
      ))}
      {guideCrops.length > 0 && (
        <Flex vertical gap={token.marginXS}>
          <Typography.Text strong>{t("garden.guideCrops")}</Typography.Text>
          <Flex wrap gap={token.marginXXS}>
            {guideCrops.map((c) => (
              <Button key={c.id} size="small" onClick={() => setOpen(c)}>
                {c.name[lang]}
              </Button>
            ))}
          </Flex>
        </Flex>
      )}
      <CropSheet crop={open} region={region} close={() => setOpen(undefined)} />
      {personal.map((r) => (
        <Card
          key={r.id}
          title={r.name}
          extra={
            manage && (
              <Button onClick={() => edit("article", r.id)}>
                {t("garden.edit")}
              </Button>
            )
          }
        >
          <Flex vertical gap={token.marginXS}>
            <Typography.Paragraph style={{ margin: 0, whiteSpace: "pre-wrap" }}>
              {r.instructions}
            </Typography.Paragraph>
            <Source url={r.article} />
          </Flex>
        </Card>
      ))}
    </Flex>
  );
}
