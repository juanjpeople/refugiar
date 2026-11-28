"use client";

import { theme } from "antd";
import type { ReactNode } from "react";

export function IllustrationFrame({ background, label, children }: {
  background: string;
  label?: string;
  children: ReactNode;
}) {
  const { token } = theme.useToken();
  return (
    <svg
      viewBox="0 0 240 132"
      width="100%"
      role={label ? "img" : undefined}
      aria-label={label}
      aria-hidden={label ? undefined : true}
      style={{
        display: "block",
        maxWidth: 420,
        borderRadius: token.borderRadiusLG,
        background,
        border: `1px solid ${token.colorBorderSecondary}`,
      }}
    >
      <rect x="8" y="8" width="224" height="116" rx="10" fill={token.colorBgContainer} opacity="0.76" />

      {children}
    </svg>
  );
}
