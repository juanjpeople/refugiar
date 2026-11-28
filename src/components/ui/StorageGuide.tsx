"use client";

import { Flex, Typography, theme } from "antd";
import { Barcode, Check, QrCode, Smartphone } from "lucide-react";
import { useT } from "@/i18n";
import { IllustrationFrame } from "./IllustrationFrame";

type Scene = "stick" | "scan" | "choose" | "box" | "product";

function StorageScene({ scene }: { scene: Scene }) {
  const { token } = theme.useToken();
  return (
    <IllustrationFrame background={token.colorPrimaryBg}>
      <g stroke={token.colorText} strokeWidth="3" strokeLinejoin="round" fill={token.colorBgContainer}>
        {scene === "product" ? <>
          <path d="M82 32 L96 20 H147 L157 32 V106 H82 Z M82 32 H157 M143 33 V106" />
          <Barcode x="94" y="53" width="43" height="38" color={token.colorPrimary} />
        </> : <>
          <path d="M40 51 L59 33 H145 L158 51 V98 H40 Z M40 51 H158" />
          <path d="M83 63 H113" strokeLinecap="round" />
          <QrCode x="120" y="69" width="24" height="24" color={token.colorPrimary} />
          {scene === "stick" && <path d="M183 53 Q173 73 150 78 M157 68 L150 78 L162 80" fill="none" stroke={token.colorPrimary} />}
          {(scene === "scan" || scene === "choose") && <>
            <rect x="151" y="34" width="44" height="75" rx="7" />
            <Smartphone x="148" y="30" width="50" height="81" />
            {scene === "scan" ? <QrCode x="161" y="57" width="24" height="24" color={token.colorPrimary} /> : <Check x="159" y="55" width="29" height="29" color={token.colorPrimary} />}
          </>}
        </>}
      </g>
    </IllustrationFrame>
  );
}

export function StorageGuide({ mode }: { mode: "labels" | "codes" }) {
  const t = useT();
  const { token } = theme.useToken();
  const scenes: Scene[] = mode === "labels" ? ["stick", "scan", "choose"] : ["box", "product"];
  return <Flex gap={token.marginSM} wrap>
    {scenes.map(scene => <figure key={scene} style={{ margin: 0, flex: "1 1 7rem" }}>
      <StorageScene scene={scene} />
      <figcaption><Typography.Text>{t(`labels.guide.${scene}`)}</Typography.Text></figcaption>
    </figure>)}
  </Flex>;
}
