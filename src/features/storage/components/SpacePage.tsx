"use client";

import { Button, Dropdown, theme } from "antd";
import { Boxes, Camera, CopyPlus, EllipsisVertical, Images, ListChecks, MapPinOff, Pencil, Plus, Printer, Sprout, Trash2 } from "lucide-react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useState } from "react";
import { RequirePermission } from "@/components/auth/RequirePermission";
import { DetailMissing, DetailPage, IconTile, PathCrumbs, ViewSwitcher } from "@/components/ui";
import { useTrackVisit } from "@/components/layout/useShell";
import { usePreferences, useSetPreference } from "@/hooks/usePreferences";
import { useT } from "@/i18n";
import { cameraHref, organizeHref, photosHref, spaceHref } from "@/lib/navigation/routes";
import { usePageCrumbs } from "@/store/useBreadcrumbStore";
import { spaceAppearance } from "../domain";
import { useStorageOverview } from "../hooks";
import { entryPath, flattenOverview, spaceTotals } from "../views";
import { InventoryDisplayMenu } from "./InventoryDisplayMenu";
import { StorageHighlights } from "./StorageHighlights";
import { BulkContainersModal } from "./StorageForms";
import { StorageDialogs, useStorageViewActions, type StorageDialog } from "./StoragePage";
import { CardsView, labelOf, ListView, PlanView, useViewOptions, ViewStage } from "./StorageViews";

/** Un recinto con todo lo que tiene: sus muebles en el plano (o en lista o tarjetas) y lo que hay que reponer. */
export function SpacePage() {
  const t = useT();
  const { token } = theme.useToken();
  const router = useRouter();
  const id = useSearchParams().get("id") ?? "";
  const spaces = useStorageOverview();
  const space = spaces?.find((candidate) => candidate.id === id);
  const { spaceView } = usePreferences();
  const setPreference = useSetPreference();
  const options = useViewOptions();
  const [dialog, setDialog] = useState<StorageDialog>(null);
  const [bulkOpen, setBulkOpen] = useState(false);
  const actions = useStorageViewActions(setDialog, () => router.push("/inventario"));
  useTrackVisit(space ? spaceHref(space.id) : null);
  usePageCrumbs(space ? [{ label: space.name }] : null);

  if (!space) {
    return <DetailMissing loading={spaces === undefined} icon={MapPinOff} title={t("errors.notFound.space")} backHref="/inventario" backLabel={t("qr.back")} />;
  }

  const { color, Icon } = spaceAppearance(space);
  const totals = spaceTotals(space);
  const all = flattenOverview([space]);
  const menu = [
    { key: "photos", icon: <Images />, label: <Link href={photosHref({ space: space.id })}>{t("photos.title")}</Link> },
    ...(actions.onAddContainer ? [{ key: "organize", icon: <ListChecks />, label: <Link href={organizeHref(space.id)}>{t("organize.title")}</Link> }] : []),
    ...(actions.onAddContainer ? [{ key: "many", icon: <CopyPlus />, label: t("storage.bulk.title"), onClick: () => setBulkOpen(true) }] : []),
    ...(actions.onEditSpace ? [{ key: "edit", icon: <Pencil />, label: t("storage.editSpace"), onClick: () => actions.onEditSpace?.(space) }] : []),
    ...(actions.onDeleteSpace ? [{ type: "divider" as const }, { key: "delete", danger: true, icon: <Trash2 />, label: t("storage.delete"), onClick: () => actions.onDeleteSpace?.(space) }] : []),
  ];

  return (
    <RequirePermission perform="inventory.view">
      <DetailPage
        header={{
          crumbs: <PathCrumbs items={[{ label: t("storage.title"), href: "/inventario", icon: Boxes }, { label: space.name }]} />,
          leading: <IconTile icon={Icon} color={color} size={token.controlHeightLG + token.padding} solid />,
          title: space.name,
          description: [
            // El tipo, solo si el nombre no lo dice ya ("Taller" no necesita "Taller").
            space.name.toLocaleLowerCase().includes(t(`storage.spaceKinds.${space.kind}`).toLocaleLowerCase()) ? null : t(`storage.spaceKinds.${space.kind}`),
            t("storage.containerCount", { count: totals.containers }),
            t("storage.itemCount", { count: totals.items }),
          ].filter(Boolean).join(" · "),
          extra: (
            <>
              {/* El recinto del jardín guarda las cosas; las plantas y sus rutinas viven en Huerta. */}
              {space.kind === "garden" && <Link href="/huerta"><Button icon={<Sprout />}>{t("storage.openGarden")}</Button></Link>}
              <Link href={cameraHref({ space: space.id })}><Button icon={<Camera />}>{t("camera.openMode")}</Button></Link>
              {actions.onAddContainer && (
                <Button type="primary" icon={<Plus />} onClick={() => actions.onAddContainer?.(space.id)}>
                  {t("storage.addContainer")}
                </Button>
              )}
              {(all.length > 0 || menu.length > 0) && (
                <Dropdown
                  trigger={["click"]}
                  menu={{
                    items: [
                      ...(all.length > 0 ? [{ key: "labels", icon: <Printer />, label: t("storage.printAllLabels"), onClick: () => actions.onLabels?.(all.map((entry) => labelOf(entry.container, entryPath(entry)))) }] : []),
                      ...menu,
                    ],
                  }}
                >
                  <Button icon={<EllipsisVertical />} aria-label={t("common.moreActions")} />
                </Dropdown>
              )}
            </>
          ),
        }}
        summary={<StorageHighlights spaces={[space]} spaceId={space.id} />}
        sections={[
          {
            id: "contenido",
            header: {
              title: t("storage.inThisSpace"),
              description: t("storage.containerCount", { count: totals.containers }),
              extra: (
                <>
                  <ViewSwitcher label={t("storage.views.label")} value={spaceView} options={options.space} onChange={(view) => setPreference("spaceView", view)} />
                  <InventoryDisplayMenu />
                </>
              ),
            },
            content: (
              <div style={{ marginTop: token.marginSM }}>
                <ViewStage view={spaceView}>
                  {spaceView === "plan" && <PlanView spaces={[space]} actions={actions} single />}
                  {spaceView === "list" && <ListView spaces={[space]} single />}
                  {spaceView === "cards" && <CardsView spaces={[space]} actions={actions} single />}
                </ViewStage>
              </div>
            ),
          },
        ]}
      >
        <StorageDialogs dialog={dialog} onClose={() => setDialog(null)} />
        <BulkContainersModal
          open={bulkOpen}
          spaceId={space.id}
          onClose={() => setBulkOpen(false)}
          onCreated={(created, where) => setDialog({ kind: "labels", labels: created.map((container) => labelOf(container, where)) })}
        />
      </DetailPage>
    </RequirePermission>
  );
}
