<!-- BEGIN:nextjs-agent-rules -->

# This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

## Forma de trabajo

- Una tanda = un PR = un deploy. Lo pedido se termina entero en ese PR, sin partirlo en PRs chicos.
- Preferencia persistente del dueño: agrupar también los ajustes de recetas, inventario y Android que se sumen durante la tanda en el mismo PR abierto. Evitar PRs y deploys adicionales porque consumen presupuesto. No habilitar previews ni builds automáticos de ramas secundarias; no se usan. Si se pide dividir una tanda, advertir primero el impacto en builds/deploys.
- Ramas `feat/…` o `fix/…`. Nunca `claude/…`.
- El dueño prueba en la UI. Priorizar las mejoras de código y de experiencia. Agregar un test
  solo cuando cubra un riesgo concreto que los controles existentes dejan sin cubrir y su
  beneficio justifique mantenerlo. Por defecto se aprovecha lo que ya existe. El agente no
  corre navegadores (Playwright, capturas). Respetar cuando el dueño pida omitir pruebas en
  una tanda.
- El PR que cierra algo lo anota en `ROADMAP.md` (✅ Hecho) y actualiza la página de esa funcionalidad.

## Costos y servicios externos

Refugiar debe poder mantenerse dentro de la capa gratuita. No introducir dependencias
que exijan tarjeta, activar facturación, planes pagos o suscripciones adicionales sin
plantear el requisito y obtener autorización explícita antes de implementarlas.
Conservar `/admin` sin Cloudflare Access/Zero Trust; ver `docs/ADMIN.md`.
Documentar límites de uso reales: no prometer uso ilimitado ni convertir automáticamente
un límite gratuito en consumo pago.

## Sistema visual

La página `/design` (`src/app/design/`) es el estándar de la UI: usa el código real y muestra
cómo se ve, se mueve y habla la app, con flujos completos de referencia (almacenamiento y
recetas). Antes de tocar una pantalla, recorrela (casa demo → perfil Administrador → `/design`).

- Nada se usa en una pantalla si antes no está en `/design`: primero la pieza en
  `src/components/ui` (exportada en `index.ts`), después su `DemoBlock` en `/design`.
- Colores, radios y tamaños con `theme.useToken()`; movimiento con `src/components/motion` y los
  tokens de `src/lib/motion.ts` (`DURATION`, `SPRING`, `HOVER_LIFT`, `TAP`). Toda pantalla entra
  en cascada (`Reveal`/`Stagger`) y todo lo que se toca responde.
- Todo texto por `t()`; voseo, una idea por oración (ver "Voz y textos" en `/design`).
- Ante una decisión de UI, gana la opción de mejor calidad visual, fiel a la firma original.
- `scripts/design-lint.test.mjs` (corre con `npm test`) frena colores fijos, textos por idioma en
  componentes, íconos con `size`, tamaños de letra fijos y piezas sin documentar. Repasá la lista
  "Revisión antes de un PR" de `/design`.

## Dónde está cada cosa

- `docs/MAPA.md`: mapa de la app (secciones, rutas, código, datos, estado y qué doc leer). Empezá por acá.
- `ROADMAP.md`: el único plan (lo abierto, lo congelado y el historial). Cada PR lo actualiza.
- `docs/features/<sección>.md`: qué hace cada sección y sus límites. No crear planes sueltos en otros archivos.
