"use client";
import { Button, Card, Collapse, Flex, Input, Typography, theme } from "antd";
import { useState } from "react";
import { useT } from "@/i18n";
import type { GardenRow } from "../domain";
import type { Editor } from "./RecordForm";

const guides = {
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
function Source({ url }: { url?: string }) {
  const t = useT();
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
  products,
}: {
  rows: GardenRow[];
  manage: boolean;
  edit: (mode: Editor, id?: string, suggested?: string) => void;
  products?: boolean;
}) {
  const t = useT();
  const { token } = theme.useToken();
  const [query, setQuery] = useState("");
  const matches = (value: string) => value.toLocaleLowerCase().includes(query.trim().toLocaleLowerCase());
  const personal = rows
    .filter((r) => r.kind === "product" || r.kind === "article")
    .filter((r) => r.kind === (products ? "product" : "article") && matches(r.name + " " + r.instructions));
  const sections = (Object.keys(guides) as (keyof typeof guides)[]).filter((k) =>
    matches(t(`garden.${k}Title`) + " " + t(`garden.${k}Body`)),
  );
  return (
    <Flex vertical gap={token.margin}>
      <Input.Search
        aria-label={t("garden.guideFilter")}
        placeholder={t("garden.guideFilter")}
        value={query}
        onChange={(e) => setQuery(e.target.value)}
      />
      {manage && (
        <Flex wrap gap={token.marginXS}>
          <Button type="primary" onClick={() => edit(products ? "product" : "article")}>
            {t(products ? "garden.addProduct" : "garden.articleTitle")}
          </Button>
          {products && <Button onClick={() => edit("preparation")}>{t("garden.preparation")}</Button>}
          {products && <Button onClick={() => edit("field")}>{t("garden.field")}</Button>}
        </Flex>
      )}
      {products &&
        rows
          .filter((r) => r.kind === "field")
          .map((f) => (
            <Card
              size="small"
              key={f.id}
              title={f.name}
              extra={manage && <Button onClick={() => edit("field", f.id)}>{t("garden.edit")}</Button>}
            >
              {t(`garden.${f.fieldType}`)} · {f.unit}
            </Card>
          ))}
      {!products && (
        <Collapse
          items={sections.map((k) => ({
            key: k,
            label: t(`garden.${k}Title`),
            children: (
              <>
                <p>{t(`garden.${k}Body`)}</p>
                <Source url={guides[k]} />
                {manage && ["coffee", "compost"].includes(k) && (
                  <p>
                    <Button onClick={() => edit("preparation", undefined, t(`garden.${k}Title`))}>
                      {t("garden.preparation")}
                    </Button>
                  </p>
                )}
              </>
            ),
          }))}
        />
      )}
      {products &&
        rows
          .filter((r) => r.kind === "preparation")
          .filter((r) => matches(r.name))
          .map((r) => (
            <Card
              key={r.id}
              title={r.name}
              extra={manage && <Button onClick={() => edit("preparation", r.id)}>{t("garden.edit")}</Button>}
            >
              <p>
                {t(`garden.${r.status}`)} · {r.place} · {r.date}
              </p>
              <p>{r.ingredients}</p>
              <p>{r.instructions}</p>
              <p>
                {t("garden.inspectOn")} · {r.inspectOn}
              </p>
            </Card>
          ))}
      {personal.map((r) => (
        <Card
          key={r.id}
          title={r.name}
          extra={manage && <Button onClick={() => edit(r.kind, r.id)}>{t("garden.edit")}</Button>}
        >
          {r.kind === "product" && (
            <p>
              {r.brand} · {r.crop} · {r.rate} {r.unit} · {t("garden.waitDays")}: {r.waitDays}
            </p>
          )}
          {r.kind === "product" &&
            r.articleIds?.map((id) => {
              const article = rows.find((a) => a.id === id);
              return (
                article?.kind === "article" && (
                  <Collapse
                    key={id}
                    items={[
                      {
                        key: id,
                        label: article.name,
                        children: (
                          <>
                            <p>{article.instructions}</p>
                            <Source url={article.article} />
                          </>
                        ),
                      },
                    ]}
                  />
                )
              );
            })}
          <Typography.Paragraph style={{ whiteSpace: "pre-wrap" }}>{r.instructions}</Typography.Paragraph>
          <Source url={r.article} />
        </Card>
      ))}
    </Flex>
  );
}
