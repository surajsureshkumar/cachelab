"use server";

import { revalidatePath, revalidateTag } from "next/cache";
import { toggleFeatureFlag } from "@/lib/feature-flags";
import type { FeatureFlags } from "@/lib/feature-flags";

export async function toggleFlag(key: keyof FeatureFlags) {
  toggleFeatureFlag(key);
  // revalidatePath re-renders the page so live values update.
  // Deliberately NOT calling revalidateTag — the cached panel stays stale.
  // That staleness is the point of this experiment.
  revalidatePath("/edge-cases");
}

export async function toggleFlagAndRevalidate(key: keyof FeatureFlags) {
  toggleFeatureFlag(key);
  revalidateTag("feature-flags", "hours");
  revalidatePath("/edge-cases");
}
