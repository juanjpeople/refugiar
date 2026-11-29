import { useLiveQuery } from "dexie-react-hooks";
import { db } from "@/lib/db";
export function useGarden() {
  return useLiveQuery(() => db.garden.toArray(), []);
}
