// Deletes the caller's photos, then the account. Their database rows go with it.
import { ok, Problem, serve } from "../_shared/common.ts";

serve(async ({ admin, userId, body }) => {
  if (body.confirm !== "DELETE") throw new Problem("Please confirm first.");
  for (const name of ["wardrobe", "garments"]) {
    const bucket = admin.storage.from(name);
    for (;;) {
      const files = ok(await bucket.list(userId, { limit: 100 })) ?? [];
      if (!files.length) break;
      const gone = ok(await bucket.remove(files.map((f) => `${userId}/${f.name}`))) ?? [];
      if (!gone.length) throw new Error("photos could not be deleted");
    }
  }
  const { error } = await admin.auth.admin.deleteUser(userId);
  if (error) throw error;
  return { deleted: true };
});
