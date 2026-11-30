"use client";

import { Flex, Typography, theme } from "antd";
import { tint, type AppearanceColor } from "@/lib/appearance";
import { useI18n } from "@/i18n";

export interface SeasonSegment {
  key: string;
  label: string;
  months: number[];
  color: AppearanceColor;
}

/**
 * Doce meses en una fila por tipo de tarea (siembra, almácigo, trasplante…).
 * Resalta el mes actual. Se lee sin leyenda aparte: cada fila lleva su nombre.
 */
export function SeasonBar({
  segments,
  current,
  label,
}: {
  segments: SeasonSegment[];
  current?: number;
  label: string;
}) {
  const { token } = theme.useToken();
  const { locale } = useI18n();
  const initials = Array.from({ length: 12 }, (_, i) =>
    new Date(2020, i, 1).toLocaleString(locale, { month: "narrow" }),
  );
  const longNames = Array.from({ length: 12 }, (_, i) =>
    new Date(2020, i, 1).toLocaleString(locale, { month: "long" }),
  );
  const grid = {
    display: "grid",
    gridTemplateColumns: "repeat(12, minmax(0, 1fr))",
    gap: token.marginXXS / 2,
    flex: 1,
  } as const;
  const name = {
    width: "30%",
    minWidth: 72,
    maxWidth: 120,
    fontSize: token.fontSizeSM,
  } as const;
  return (
    <Flex vertical gap={token.marginXXS} role="table" aria-label={label}>
      <Flex gap={token.marginXS} align="center" role="row">
        <span style={name} />
        <div style={grid}>
          {initials.map((m, i) => (
            <Typography.Text
              key={i}
              type={current === i + 1 ? undefined : "secondary"}
              strong={current === i + 1}
              style={{ textAlign: "center", fontSize: token.fontSizeSM }}
            >
              {m}
            </Typography.Text>
          ))}
        </div>
      </Flex>
      {segments
        .filter((s) => s.months.length)
        .map((s) => {
          const tone = tint(token, s.color);
          return (
            <Flex key={s.key} gap={token.marginXS} align="center" role="row">
              <Typography.Text style={name} ellipsis>
                {s.label}
              </Typography.Text>
              <div style={grid}>
                {Array.from({ length: 12 }, (_, i) => {
                  const on = s.months.includes(i + 1);
                  return (
                    <span
                      key={i}
                      role="cell"
                      aria-label={
                        on ? `${longNames[i]}: ${s.label}` : longNames[i]
                      }
                      style={{
                        height: token.controlHeightSM / 2,
                        borderRadius: token.borderRadiusXS,
                        background: on ? tone.solid : token.colorFillTertiary,
                        outline:
                          current === i + 1
                            ? `2px solid ${token.colorText}`
                            : undefined,
                        outlineOffset: 1,
                      }}
                    />
                  );
                })}
              </div>
            </Flex>
          );
        })}
    </Flex>
  );
}
