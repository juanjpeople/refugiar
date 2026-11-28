import { useLiveQuery } from "dexie-react-hooks";
import { LoadingSkeleton, ReviewChecklist } from "@/components/ui";
import { formatQuantity } from "@/features/inventory/format";
import { HOME_LIST_ID } from "@/features/shopping/domain";
import { useI18n } from "@/i18n";
import { db } from "@/lib/db";
import { ingredientCheckKey, shoppingAmounts, type AvailabilityReport } from "../domain";

type ReviewProps = {
  report: AvailabilityReport;
  useStock?: boolean;
  title: string;
  description: string;
  onConfirm: (selected: string[]) => Promise<boolean>;
  onClose: () => void;
};

export function ShoppingReview(props: ReviewProps) {
  const pending = useLiveQuery(() => db.shoppingList.where("[listId+status]").equals([HOME_LIST_ID, "pending"]).toArray());
  if (!pending) return <LoadingSkeleton />;
  return <ShoppingReviewForm {...props} pending={pending} />;
}

export function ShoppingReviewForm({ report, useStock = true, pending, title, description, onConfirm, onClose }: ReviewProps & {
  pending: Parameters<typeof shoppingAmounts>[1];
}) {
  const { t, format } = useI18n();
  const options = report.checks.filter(check => !useStock || check.state !== "ok").map(check => {
    const { add, available, onList, unit } = shoppingAmounts(check, pending, useStock);
    const quantity = (value: number) => formatQuantity(t, value, unit, format.number);
    const details = [t("recipes.review.need", { amount: quantity(check.needed) })];
    if (available !== undefined) details.push(t("recipes.review.have", { amount: quantity(available) }));
    else if (useStock) details.push(t("recipes.review.unknown"));
    details.push(t("recipes.review.pending", { amount: quantity(onList) }));
    return {
      value: ingredientCheckKey(check),
      label: t("recipes.review.line", { name: check.ingredient.name, amount: quantity(add) }),
      detail: details.join(" · "),
      checked: add > 0 && (!useStock || check.state !== "unlinked"),
      disabled: add === 0,
    };
  });
  return <ReviewChecklist {...{ title, description, options, onConfirm, onClose }} />;
}
