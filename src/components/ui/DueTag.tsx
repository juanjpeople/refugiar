"use client";

import { Tag } from "antd";
import { motion } from "framer-motion";
import { AlarmClock, CalendarClock, Clock } from "lucide-react";
import { useT } from "@/i18n";
import { SPRING } from "@/lib/motion";

/**
 * Cuándo toca algo que se repite (regar, fertilizar, sembrar otra tanda). `inDays` negativo:
 * atrasado, en rojo; 0: hoy, en dorado; positivo: dentro de tantos días, neutro. Hace "pop" al
 * cambiar, como StockTag.
 */
export function DueTag({ inDays }: { inDays: number }) {
  const t = useT();
  const state = inDays < 0 ? "late" : inDays === 0 ? "today" : "soon";
  const meta = {
    late: { color: "error", Icon: AlarmClock, text: t("due.late", { count: -inDays }) },
    today: { color: "warning", Icon: Clock, text: t("due.today") },
    soon: { color: "default", Icon: CalendarClock, text: t("due.soon", { count: inDays }) },
  }[state];
  return (
    <motion.span
      key={state}
      initial={{ scale: 0.8, opacity: 0 }}
      animate={{ scale: 1, opacity: 1 }}
      transition={SPRING.snappy}
      style={{ display: "inline-flex" }}
    >
      <Tag color={meta.color} variant="filled" icon={<meta.Icon />} style={{ marginInlineEnd: 0 }}>
        {meta.text}
      </Tag>
    </motion.span>
  );
}
