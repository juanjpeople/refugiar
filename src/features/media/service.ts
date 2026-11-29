/**
 * Servicio de fotos: ÚNICO punto que las escribe. El permiso depende de a quién pertenecen
 * (las fotos de una receta las maneja quien puede editar recetas).
 */
import { assertCan, type Actor, type Permission } from "@/lib/auth/permissions";
import { db } from "@/lib/db";
import { canSee } from "@/lib/sync/scope";
import { PermissionError, NotFoundError, ValidationError } from "@/lib/errors";
import { createId } from "@/lib/id";
import { compressImage } from "@/lib/images";
import { getSyncLink } from "@/lib/sync/middleware";
import { newPhotoKey, queuePhotoDeletes } from "@/lib/sync/photos";
import { PHOTO_LIMITS, type PhotoOwner } from "./domain";

const MANAGE: Record<PhotoOwner, Permission> = { garden: "garden.manage", recipe: "recipes.manage", container: "storage.manage", project: "projects.manage", item: "inventory.adjust", emergency: "calendar.manage" };

/** Comprime y guarda fotos. Devuelve los ids, en el mismo orden. */
export async function addPhotos(actor: Actor | null, ownerType: PhotoOwner, ownerId: string, files: File[]) {
  if (ownerType === "garden") throw new ValidationError("garden.invalid");
  assertCan(actor, MANAGE[ownerType]);
  const existing = await db.photos.where("[ownerType+ownerId]").equals([ownerType, ownerId]).count();
  if (existing + files.length > PHOTO_LIMITS.maxPerOwner) throw new ValidationError("errors.validation.tooManyPhotos", { max: PHOTO_LIMITS.maxPerOwner });

  // Comprimir es lo lento: se hace antes de abrir la transacción (IndexedDB no espera promesas ajenas).
  const prepared = [];
  for (const file of files) {
    if (!file.type.startsWith("image/")) throw new ValidationError("errors.validation.notAnImage");
    if (file.size > PHOTO_LIMITS.maxInputBytes) throw new ValidationError("errors.validation.imageTooLarge");
    try {
      prepared.push(await compressImage(file, PHOTO_LIMITS));
    } catch {
      throw new ValidationError("errors.validation.notAnImage");
    }
  }

  const now = Date.now();
  // Con la casa en la nube, cada foto nace con su clave (sus bytes se suben cifrados con ella).
  const cloud = !!getSyncLink();
  const photos = prepared.map((image, index) => ({
    ...image,
    id: createId(),
    ownerType,
    ownerId,
    mime: image.blob.type || undefined,
    ...(cloud ? { key: newPhotoKey() } : {}),
    createdBy: actor.id,
    createdAt: now + index,
  }));
  await db.transaction("rw", db.photos, db.recipes, db.containers, db.projects, db.inventory, async () => {
    const owner = ownerType === "project" ? await db.projects.get(ownerId) : ownerType === "container" ? await db.containers.get(ownerId) : ownerType === "item" ? await db.inventory.get(ownerId) : ownerType === "emergency" ? await db.houseSettings.get(ownerId as `emergency:${string}`) : await db.recipes.get(ownerId);
    if (ownerType === "project" && owner && !canSee(actor, owner as { privacy?: unknown; createdBy?: string })) throw new PermissionError("projects.manage");
    if (!owner) throw new NotFoundError(ownerType === "container" ? "errors.notFound.container" : ownerType === "item" ? "errors.notFound.item" : "errors.notFound.recipe");
    // Revalidar dentro de la transacción: otra pestaña pudo agregar fotos mientras se comprimían.
    const count = await db.photos.where("[ownerType+ownerId]").equals([ownerType, ownerId]).count();
    if (count + photos.length > PHOTO_LIMITS.maxPerOwner) throw new ValidationError("errors.validation.tooManyPhotos", { max: PHOTO_LIMITS.maxPerOwner });
    await db.photos.bulkAdd(photos);
  });
  return photos.map((photo) => photo.id);
}

export async function deletePhoto(actor: Actor | null, id: string) {
  const photo = await db.photos.get(id);
  if (!photo) return;
  assertCan(actor, MANAGE[photo.ownerType]);
  if(photo.ownerType === "project") {const project=await db.projects.get(photo.ownerId);if(project&&!canSee(actor,project))throw new PermissionError("projects.manage");}
  await db.transaction("rw", db.photos, db.recipes, db.photoDeletes, async () => {
    await queuePhotoDeletes([id], photo.gardener);
    await db.photos.delete(id);
    // Si era la portada, la receta se queda sin portada (o toma la siguiente foto).
    if (photo.ownerType === "recipe") {
      const recipe = await db.recipes.get(photo.ownerId);
      if (recipe?.coverPhotoId === id) {
        const next = await db.photos.where("[ownerType+ownerId]").equals(["recipe", photo.ownerId]).first();
        await db.recipes.update(recipe.id, { coverPhotoId: next?.id });
      }
    }
  });
}

/** Borra todas las fotos de algo (al borrarlo). Para otros servicios, dentro de su transacción. */
export async function deletePhotosOfWithin(ownerType: PhotoOwner, ownerId: string) {
  const ids = await db.photos.where("[ownerType+ownerId]").equals([ownerType, ownerId]).primaryKeys();
  await queuePhotoDeletes(ids);
  await db.photos.where("[ownerType+ownerId]").equals([ownerType, ownerId]).delete();
}
