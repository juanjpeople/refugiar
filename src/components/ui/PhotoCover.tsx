"use client";

import { Flex, Typography, theme } from "antd";
import { motion } from "framer-motion";
import type { LucideIcon } from "lucide-react";
import type { ReactNode } from "react";
import { tint, type AppearanceColor } from "@/lib/appearance";
import { DURATION, EASE_OUT } from "@/lib/motion";
import { IconTile } from "./IconTile";

interface PhotoCoverProps {
  /** Foto de portada. Sin foto, un fondo del color de la entidad con su ícono. */
  src?: string;
  /** Texto alternativo de la foto (qué muestra). */
  alt: string;
  icon: LucideIcon;
  color?: AppearanceColor;
  title: ReactNode;
  /** Dónde está o de qué es parte; puede ser un enlace. */
  subtitle?: ReactNode;
  /** Estado en etiquetas (etapa, próxima tarea). */
  tags?: ReactNode;
  /** Botones arriba a la derecha (cerrar, más acciones). */
  actions?: ReactNode;
  /** Abre la foto completa. */
  onOpen?: () => void;
  /** Color en el que se funde la foto: el fondo de lo que sigue abajo. */
  fadeTo?: string;
  /** Margen negativo para llegar a los bordes del panel que la contiene. */
  bleed?: number;
}

/**
 * Portada de una ficha: la foto arriba, fundida con la página, y el nombre y el estado encima.
 * Sin foto, el mismo lugar se llena con el color y el ícono de la entidad, así ninguna ficha queda
 * vacía. Tocar la foto la abre completa.
 */
export function PhotoCover({ src, alt, icon: Icon, color = "green", title, subtitle, tags, actions, onOpen, fadeTo, bleed = 0 }: PhotoCoverProps) {
  const { token } = theme.useToken();
  const palette = tint(token, color);
  const fade = fadeTo ?? token.colorBgContainer;
  const height = token.controlHeightLG * 7;
  return (
    <div
      style={{
        position: "relative",
        height,
        margin: bleed ? `${-bleed}px ${-bleed}px 0` : 0,
        overflow: "hidden",
        borderRadius: bleed ? 0 : token.borderRadiusLG,
        background: `linear-gradient(135deg, ${palette.bg}, ${palette.bgHover})`,
      }}
    >
      {src ? (
        <button
          type="button"
          aria-label={alt}
          onClick={onOpen}
          disabled={!onOpen}
          style={{ position: "absolute", inset: 0, padding: 0, border: "none", background: "none", cursor: onOpen ? "zoom-in" : "default" }}
        >
          <motion.img
            key={src}
            src={src}
            alt={alt}
            initial={{ opacity: 0, scale: 1.08 }}
            animate={{ opacity: 1, scale: 1 }}
            whileHover={onOpen ? { scale: 1.03 } : undefined}
            transition={{ duration: DURATION.slow, ease: EASE_OUT }}
            style={{ width: "100%", height: "100%", objectFit: "cover", objectPosition: "center 35%", display: "block" }}
          />
        </button>
      ) : (
        <span
          aria-hidden
          style={{
            position: "absolute",
            right: -token.marginLG,
            top: -token.marginLG,
            color: palette.border,
            fontSize: height * 0.9,
            lineHeight: 0,
            transform: "rotate(-12deg)",
          }}
        >
          <Icon />
        </span>
      )}
      <div
        aria-hidden
        style={{
          position: "absolute",
          inset: 0,
          pointerEvents: "none",
          background: `linear-gradient(to bottom, transparent 25%, ${fade} 88%)`,
        }}
      />
      {actions && (
        <Flex gap={token.marginXS} style={{ position: "absolute", top: token.paddingSM, right: token.paddingSM }}>
          {actions}
        </Flex>
      )}
      <Flex
        vertical
        gap={token.marginXXS}
        style={{
          position: "absolute",
          left: bleed || token.padding,
          right: bleed || token.padding,
          bottom: token.paddingSM,
          pointerEvents: "none",
          // Un halo del color de la página: el texto se lee aunque la foto sea clara u oscura.
          textShadow: `0 0 ${token.paddingSM}px ${fade}, 0 0 ${token.paddingXS}px ${fade}`,
        }}
      >
        <Flex align="center" gap={token.marginSM} style={{ minWidth: 0 }}>
          <IconTile icon={Icon} color={color} size={token.controlHeightLG} solid />
          <Flex vertical style={{ minWidth: 0 }}>
            <Typography.Title level={3} ellipsis style={{ margin: 0 }}>
              {title}
            </Typography.Title>
            {subtitle && (
              <Typography.Text type="secondary" ellipsis style={{ pointerEvents: "auto" }}>
                {subtitle}
              </Typography.Text>
            )}
          </Flex>
        </Flex>
        {tags && (
          <Flex wrap gap={token.marginXXS} style={{ pointerEvents: "auto" }}>
            {tags}
          </Flex>
        )}
      </Flex>
    </div>
  );
}
