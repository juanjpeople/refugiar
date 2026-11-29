import "fake-indexeddb/auto";
import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import { db } from "@/lib/db";
import { setSyncLink } from "./middleware";
import { newPhotoKey, uploadPendingPhotos, flushPendingPhotoDeletes, queuePhotoDeletes } from "./photos";

const householdId = "11111111-1111-4111-8111-111111111111";
const photoId = "22222222-2222-4222-8222-222222222222";
const originalFetch = globalThis.fetch;

before(async () => {
  await db.delete();
  await db.open();
  setSyncLink({ householdId, userId: "ana", deviceId: "telefono" });
});

after(async () => {
  globalThis.fetch = originalFetch;
  setSyncLink(null);
  db.close();
});

test("un borrado remoto se conserva hasta que el servidor lo confirma", async () => {
  await queuePhotoDeletes([photoId]);
  assert.equal(await db.photoDeletes.count(), 1);

  globalThis.fetch = async () => new Response(JSON.stringify({ error: "server" }), { status: 503, headers: { "Content-Type": "application/json" } });
  await assert.rejects(flushPendingPhotoDeletes(householdId));
  assert.equal(await db.photoDeletes.count(), 1);

  let request: { method?: string; url?: string } = {};
  globalThis.fetch = async (input, init) => {
    request = { method: init?.method, url: String(input) };
    return Response.json({ ok: true });
  };
  await flushPendingPhotoDeletes(householdId);

  assert.deepEqual(request, {
    method: "DELETE",
    url: `/api/households/${householdId}/photos/${photoId}`,
  });
  assert.equal(await db.photoDeletes.count(), 0);
});

test("una foto de ayudante conserva su miniatura confirmada y reintenta la completa con los mismos bytes cifrados", async () => {
  const id = crypto.randomUUID();
  const original = new Uint8Array([1,2,3,4]);
  const blob = new Blob([original], {type:"image/webp"});
  await db.photos.add({id,ownerType:"garden",ownerId:"event",gardener:"member-kid",createdBy:"profile",createdAt:1,
    key:newPhotoKey(),width:1,height:1,blob,thumb:blob});
  const requests: {url:string; body:Uint8Array}[] = [];
  globalThis.fetch = async (input, init) => {
    requests.push({url:String(input),body:new Uint8Array(init!.body as Uint8Array)});
    return requests.length===2 ? Response.json({error:"server"},{status:503}) : Response.json({ok:true});
  };
  await assert.rejects(uploadPendingPhotos(householdId));
  assert.equal((await db.photos.get(id))?.thumbConfirmed,true);
  await uploadPendingPhotos(householdId);
  assert.equal(requests.length,3);
  assert.ok(requests[0].url.endsWith("/thumb?gardener=member-kid"));
  assert.ok(requests[1].url.endsWith("/full?gardener=member-kid"));
  assert.deepEqual(requests[1],requests[2]);
  assert.notDeepEqual(requests[2].body,original);
  const uploaded=await db.photos.get(id);
  assert.equal(uploaded?.uploaded,true);
  assert.equal(uploaded?.sealedFull,undefined);
});
