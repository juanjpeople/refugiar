"use client";

import { theme } from "antd";
import { useState, type PointerEvent } from "react";

export interface GardenPlot {
  id: string;
  name: string;
  x: number;
  y: number;
  width: number;
  length: number;
}

type Bounds = Pick<GardenPlot, "width" | "length">;
type Selection = Omit<GardenPlot, "id" | "name">;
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
      viewBox={`0 0 ${width} ${height}`}
      style={{
        touchAction: onDraw ? "none" : undefined,
        width: "100%",
        height: token.controlHeightLG * 4,
        background: token.colorFillAlter,
        borderRadius: token.borderRadiusLG,
      }}
    >
      {plots.map((p, i) => (
        <g
          key={p.id}
          role="button"
          tabIndex={0}
          aria-label={p.name}
          aria-pressed={selected === p.id}
          style={{ cursor: "pointer" }}
          onClick={() => onSelect(p.id)}
          onKeyDown={(e) => {
            if (e.key === "Enter" || e.key === " ") {
              e.preventDefault();
              onSelect(p.id);
            }
          }}
        >
          <title>{p.name}</title>
          <rect
            x={p.x}
            y={p.y}
            width={p.width}
            height={p.length}
            fill={selected === p.id ? token.colorPrimaryBgHover : token.colorSuccessBg}
            stroke={token.colorPrimary}
            vectorEffect="non-scaling-stroke"
          />
          <text
            x={p.x + p.width / 2}
            y={p.y + p.length / 2}
            textAnchor="middle"
            dominantBaseline="central"
            fill={token.colorText}
            fontSize={Math.min(p.width, p.length) / 3}
          >
            {i + 1}
          </text>
        </g>
      ))}
      {box && (
        <rect
          x={box.x}
          y={box.y}
          width={box.width}
          height={box.length}
          stroke={token.colorPrimary}
          fill={token.colorPrimaryBgHover}
          vectorEffect="non-scaling-stroke"
        />
      )}
    </svg>
  );
}
