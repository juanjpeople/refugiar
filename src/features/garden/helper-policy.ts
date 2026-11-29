import type { Change, Row } from "@/lib/sync/merge";

export function helperAllowed(change: Change, existing: Row | undefined, userId: string, profileId: string) {
  if (
    change.k !== "put" ||
    change.moved ||
    change.u?.length ||
    Object.keys(change.d ?? {}).length ||
    !change.f
  )
    return false;
  const fields = change.f;
  if (existing)
    return (
      change.t === "photos" &&
      existing.ownerType === "garden" &&
      existing.gardener === userId &&
      existing.createdBy === profileId &&
      !change.full &&
      Object.keys(fields).every((k) => k === "uploaded" || k === "ownerType") &&
      (fields.ownerType === undefined || fields.ownerType === "garden") &&
      fields.uploaded === true
    );
  if (!change.full || fields.createdBy !== profileId || !Number.isFinite(fields.createdAt)) return false;
  const allowedKeys = (keys: string[]) => Object.keys(fields).every((key) => keys.includes(key));
  if (change.t === "photos")
    return (
      fields.ownerType === "garden" &&
      fields.gardener === userId &&
      fields.mime === "image/webp" &&
      typeof fields.ownerId === "string" &&
      typeof fields.key === "string" &&
      /^[A-Za-z0-9_-]{43}$/.test(fields.key) &&
      Number.isInteger(fields.width) &&
      Number(fields.width) > 0 &&
      Number(fields.width) <= 1600 &&
      Number.isInteger(fields.height) &&
      Number(fields.height) > 0 &&
      Number(fields.height) <= 1600 &&
      allowedKeys([
        "ownerType",
        "ownerId",
        "key",
        "mime",
        "width",
        "height",
        "createdBy",
        "createdAt",
        "gardener",
        "uploaded",
      ])
    );
  return (
    change.t === "garden" &&
    !change.id.startsWith("grant:") &&
    change.id !== "settings" &&
    fields.kind === "care" &&
    (fields.action === "water" || fields.action === "photo") &&
    typeof fields.parent === "string" &&
    typeof fields.note === "string" &&
    fields.note.length <= 2000 &&
    typeof fields.date === "string" &&
    /^\d{4}-\d{2}-\d{2}$/.test(fields.date) &&
    (fields.action === "water" ? fields.photoId === undefined : typeof fields.photoId === "string") &&
    allowedKeys(["kind", "parent", "action", "date", "note", "createdBy", "createdAt", "photoId"])
  );
}
