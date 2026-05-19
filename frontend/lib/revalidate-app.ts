"use server";

import { revalidatePath } from "next/cache";

/**
 * Invalide le cache Next pour le dashboard (toujours) et les routes listees.
 * A appeler apres une mutation API depuis un composant client.
 */
export async function revalidateAppCache(...paths: string[]) {
  const unique = new Set<string>(["/dashboard", ...paths]);
  for (const p of unique) {
    revalidatePath(p);
  }
}
