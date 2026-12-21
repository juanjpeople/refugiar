"use client";

import { Flex, theme } from "antd";
import { motion } from "framer-motion";
import type { LucideIcon } from "lucide-react";
import type { AppearanceColor } from "@/lib/appearance";
import { HOVER_LIFT, SPRING, TAP } from "@/lib/motion";
import { IconTile } from "./IconTile";

export function ActionGrid<T extends string>({ items, onChoose }: {
  items: { key: T; label: string; icon: LucideIcon; color: AppearanceColor }[];
  onChoose: (key: T) => void;
}) {
  const { token } = theme.useToken();
  return (
    <div style={{ display: "grid", gridTemplateColumns: "repeat(2, minmax(0, 1fr))", gap: token.marginXS }}>
      {items.map(({ key, label, icon, color }) => (
        <motion.button
          key={key}
          type="button"
          className="od-focusable"
          whileHover={{ y: HOVER_LIFT.chip }}
          whileTap={{ scale: TAP.card }}
          transition={SPRING.snappy}
          onClick={() => onChoose(key)}
          style={{
            padding: token.paddingSM, border: 0, borderRadius: token.borderRadiusLG,
            background: token.colorFillAlter, color: token.colorText, font: "inherit",
            cursor: "pointer", overflowWrap: "anywhere",
          }}
        >
          <Flex vertical align="center" gap={token.marginXS}>
            <IconTile icon={icon} color={color} size={token.controlHeight} />
            {label}
          </Flex>
        </motion.button>
      ))}
    </div>
  );
}
