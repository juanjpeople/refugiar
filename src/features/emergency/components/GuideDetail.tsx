"use client";

import { Button, Flex, Typography, theme } from "antd";
import { Phone } from "lucide-react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Reveal } from "@/components/motion";
import { PageHeader } from "@/components/ui";
import { useT } from "@/i18n";
import { POISON_NUMBER, telHref } from "../domain";
import { guideHref, guides, type Guide } from "../guides";

function CprLinks({ ids }: { ids: Guide["id"][] }) {
  const t = useT();
  return <Flex vertical>
    {ids.map((id) => <Link key={id} href={guideHref(id)}>{t(`emergency.guides.${id}.title`)}</Link>)}
  </Flex>;
}

export function GuideBody({ guide }: { guide: Guide }) {
  const { id, sections, call, source, url } = guide;
  const t = useT();
  const { token } = theme.useToken();
  return <Flex vertical gap={token.marginMD}>
    <Typography.Text strong>{t(`emergency.guides.${id}.first`)}</Typography.Text>
    {call && <Button type="primary" danger size="large" href={telHref(call)} icon={<Phone />}>
      {id === "gas" ? t("emergency.callOutside") : `${t("emergency.call")} ${call}`}
    </Button>}
    {id === "poisoning" && <Button size="large" href={telHref(POISON_NUMBER)} icon={<Phone />}>
      {t("emergency.public.poison")} · {POISON_NUMBER}
    </Button>}
    {sections.map((section) => <section key={section}>
      <Typography.Title level={5}>{t(`${section}.heading`)}</Typography.Title>
      <Typography.Text>{t(`${section}.body`)}</Typography.Text>
      {section === "emergency.guides.infant.collapse" && <CprLinks ids={["infantCpr"]} />}
      {section === "emergency.guides.choking.collapse" && <CprLinks ids={["childCpr", "cpr"]} />}
    </section>)}
    <Typography.Link href={url} target="_blank" rel="noreferrer">{t("emergency.guideSource")} · {source}</Typography.Link>
  </Flex>;
}

export function GuideDetail() {
  const t = useT();
  const params = useSearchParams();
  const guide = guides.find(({ id }) => id === params.get("id"));
  const back = <Link href="/emergencias#guias">{t("emergency.sections.guide")}</Link>;
  if (!guide) return back;
  return <>
    <PageHeader title={t(`emergency.guides.${guide.id}.title`)} crumbs={back} />
    <Reveal><GuideBody key={guide.id} guide={guide} /></Reveal>
  </>;
}
