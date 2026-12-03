"use server";

import { refresh, updateTag } from "next/cache";
import { toggleFeatureFlag } from "@/lib/feature-flags";
import type { FeatureFlags } from "@/lib/feature-flags";

export async function toggleFlag(key: keyof FeatureFlags) {
  toggleFeatureFlag(key);
  // refresh() re-renders the page so the live values update, without touching
  // any cached entries. Do NOT use revalidatePath("/edge-cases") here: it expires
  // the page's implicit tag, which also discards every "use cache" entry read
  // while rendering this page, so the cached panel would update too.
  // The cached panel staying stale is the point of this experiment.
  refresh();
}

export async function toggleFlagAndRevalidate(key: keyof FeatureFlags) {
  toggleFeatureFlag(key);
  // updateTag expires the "feature-flags" entry immediately and re-renders the
  // page in the action response, so the cached panel picks up the new value.
  updateTag("feature-flags");
}
