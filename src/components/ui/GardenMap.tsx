"use client";

import { Flex, Typography, theme } from "antd";
import { useState, type PointerEvent } from "react";

export interface GardenPlot {
  id: string;
  name: string;
  x: number;
  y: number;
  width: number;
  length: number;
  areaType?: "bed" | "lawn" | "pot" | "planter" | "orchard" | "tray";
  subtitle?: string;
}

type Bounds = Pick<GardenPlot, "width" | "length">;
type Selection = Pick<GardenPlot, "x" | "y" | "width" | "length">;

export function GardenMap({
  plots,
  selected,
  label,
  onSelect,
  bounds,
  onDraw,
}: {
  bounds?: Bounds;
  onDraw?: (selection: Selection) => void;
  plots: GardenPlot[];
  selected?: string;
  label: string;
  onSelect: (id: string) => void;
}) {
  const { token } = theme.useToken();
  const [anchor, setAnchor] = useState<{ x: number; y: number }>();
  const [box, setBox] = useState<Selection>();
  const width = bounds?.width ?? Math.max(1, ...plots.map((p) => p.x + p.width));
  const height = bounds?.length ?? Math.max(1, ...plots.map((p) => p.y + p.length));
  const pad = Math.max(2, Math.round(Math.min(width, height) * 0.04));

  function position(e: PointerEvent<SVGSVGElement>) {
    const matrix = e.currentTarget.getScreenCTM();
    if (!matrix) return;
    const p = new DOMPoint(e.clientX, e.clientY).matrixTransform(matrix.inverse());
    return {
      x: Math.max(0, Math.min(width, Math.round(p.x))),
      y: Math.max(0, Math.min(height, Math.round(p.y))),
    };
  }
  function selection(p: { x: number; y: number }) {
    if (!anchor) return;
    return {
      x: Math.min(p.x, anchor.x),
      y: Math.min(p.y, anchor.y),
      width: Math.abs(p.x - anchor.x),
      length: Math.abs(p.y - anchor.y),
    };
  }

  return (
    <Flex vertical gap={token.marginXXS}>
      <svg
        onPointerDown={(e) => {
          if (!onDraw) return;
          setAnchor(position(e));
          setBox(undefined);
          e.currentTarget.setPointerCapture(e.pointerId);
        }}
        onPointerMove={(e) => {
          const p = anchor && position(e);
          if (p) setBox(selection(p));
        }}
        onPointerUp={(e) => {
          const p = anchor && position(e);
          const result = p && selection(p);
          if (result && result.width && result.length) onDraw?.(result);
          setAnchor(undefined);
          setBox(undefined);
        }}
        onPointerCancel={() => {
          setAnchor(undefined);
          setBox(undefined);
        }}
        role="group"
        aria-label={label}
        viewBox={`${-pad} ${-pad} ${width + pad * 2} ${height + pad * 2}`}
        style={{
          touchAction: onDraw ? "none" : undefined,
          width: "100%",
          height: token.controlHeightLG * 4.5,
          background: token.colorFillAlter,
          borderRadius: token.borderRadiusLG,
          border: `${token.lineWidth}px dashed ${token.colorBorderSecondary}`,
        }}
      >
        {bounds && (
          <rect
            x={0}
            y={0}
            width={width}
            height={height}
            rx={Math.min(width, height) * 0.03}
            fill={token.colorBgContainer}
            stroke={token.colorBorder}
            strokeDasharray="4 4"
            vectorEffect="non-scaling-stroke"
          />
        )}
        {plots.map((p, i) => {
          const isSelected = selected === p.id;
          const isLawn = p.areaType === "lawn";
          const fill = isSelected
            ? token.colorPrimaryBgHover
            : isLawn
              ? token.colorSuccessBg
              : token.colorFillQuaternary;
          const stroke = isSelected
            ? token.colorPrimary
            : isLawn
              ? token.colorSuccess
              : token.colorBorder;
          const minSide = Math.min(p.width, p.length);
          const rx = Math.max(1, minSide * 0.06);
          const showName = p.width >= width * 0.14 && p.length >= height * 0.14;
          const areaLabel = `${((p.width * p.length) / 10000).toLocaleString(undefined, { maximumFractionDigits: 1 })} m²`;
          const titleText = [p.name, p.subtitle, `${p.width} × ${p.length} cm (${areaLabel})`]
            .filter(Boolean)
            .join(" · ");
          const shortName = p.name.length > 14 ? `${p.name.slice(0, 13)}…` : p.name;

          return (
            <g
              key={p.id}
              role="button"
              tabIndex={0}
              aria-label={p.name}
              aria-pressed={isSelected}
              style={{ cursor: "pointer" }}
              onClick={() => onSelect(p.id)}
              onKeyDown={(e) => {
                if (e.key === "Enter" || e.key === " ") {
                  e.preventDefault();
                  onSelect(p.id);
                }
              }}
            >
              <title>{titleText}</title>
              <rect
                x={p.x}
                y={p.y}
                width={p.width}
                height={p.length}
                rx={rx}
                fill={fill}
                stroke={stroke}
                strokeWidth={isSelected ? 2 : 1}
                vectorEffect="non-scaling-stroke"
              />
              {showName ? (
                <>
                  <text
                    x={p.x + p.width / 2}
                    y={p.y + p.length * 0.44}
                    textAnchor="middle"
                    dominantBaseline="central"
                    fill={token.colorText}
                    fontWeight={isSelected ? 600 : 500}
                    fontSize={Math.max(4, Math.min(p.width / Math.max(shortName.length, 4), p.length * 0.24))}
                  >
                    {shortName}
                  </text>
                  <text
                    x={p.x + p.width / 2}
                    y={p.y + p.length * 0.68}
                    textAnchor="middle"
                    dominantBaseline="central"
                    fill={token.colorTextSecondary}
                    fontSize={Math.max(3, Math.min(p.width * 0.14, p.length * 0.18))}
                  >
                    {p.subtitle ?? areaLabel}
                  </text>
                </>
              ) : (
                <text
                  x={p.x + p.width / 2}
                  y={p.y + p.length / 2}
                  textAnchor="middle"
                  dominantBaseline="central"
                  fill={token.colorText}
                  fontSize={Math.max(4, minSide / 2.5)}
                >
                  {i + 1}
                </text>
              )}
            </g>
          );
        })}
        {box && (
          <rect
            x={box.x}
            y={box.y}
            width={box.width}
            height={box.length}
            stroke={token.colorPrimary}
            fill={token.colorPrimaryBgHover}
            strokeWidth={2}
            vectorEffect="non-scaling-stroke"
          />
        )}
      </svg>
      {box && box.width > 0 && box.length > 0 && (
        <Typography.Text type="secondary" style={{ fontSize: token.fontSizeSM }}>
          {box.width} × {box.length} cm ({((box.width * box.length) / 10000).toLocaleString(undefined, { maximumFractionDigits: 2 })} m²)
        </Typography.Text>
      )}
    </Flex>
  );
}
