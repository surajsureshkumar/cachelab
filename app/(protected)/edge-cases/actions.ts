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

// Reset buttons for the broken experiments (Edge Cases 3 and 8): expire the
// shared entry so the next visitor's data is the one that gets cached.
export async function clearBrokenProfileCache() {
  updateTag("edge-broken-profile");
}

export async function clearBrokenRoleCache() {
  updateTag("edge-role-broken");
}

// Reset button for Edge Case 2: the current URL's filter gets cached next.
export async function clearBrokenProductsCache() {
  updateTag("edge-bad-products");
}
