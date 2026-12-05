import { Suspense } from "react";
import { GuideDetail } from "@/features/emergency/components/GuideDetail";

export default function GuideRoute() {
  return <Suspense fallback={null}><GuideDetail /></Suspense>;
}
