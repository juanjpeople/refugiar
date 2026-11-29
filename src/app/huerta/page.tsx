import { Suspense } from "react";
import { GardenPage } from "@/features/garden/components/GardenPage";

export default function Page() {
  return (
    <Suspense fallback={null}>
      <GardenPage />
    </Suspense>
  );
}
