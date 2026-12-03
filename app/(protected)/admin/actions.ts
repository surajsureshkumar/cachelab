"use server";

import { refresh, updateTag } from "next/cache";
import { mutateLiveRow, mutateAdminStats, getLiveRow, getAdminStats } from "@/lib/db";


// ─── Price mutation ───────────────────────────────────────────────────────────

// updateTag (not revalidateTag) expires the entry immediately, so the next
// request waits for fresh data instead of being served the old value once.
export async function updatePrice(formData: FormData) {
  const id = formData.get("id") as string;
  const price = parseFloat(formData.get("price") as string);
  if (!id || isNaN(price) || price <= 0) return;
  mutateLiveRow(id, { price });
  updateTag(`live-${id}`);
}

// Deliberately skips updateTag — demonstrates stale data under use cache.
export async function updatePriceNoRevalidate(formData: FormData) {
  const id = formData.get("id") as string;
  const price = parseFloat(formData.get("price") as string);
  if (!id || isNaN(price) || price <= 0) return;
  mutateLiveRow(id, { price });
  // No updateTag — cache is not told about the change.
}

// ─── Inventory mutation ───────────────────────────────────────────────────────

export async function updateInventory(formData: FormData) {
  const id = formData.get("id") as string;
  const inventory = parseInt(formData.get("inventory") as string, 10);
  if (!id || isNaN(inventory) || inventory < 0) return;
  mutateLiveRow(id, { inventory });
  updateTag(`live-${id}`);
}

// ─── Simulate an order ────────────────────────────────────────────────────────

export async function simulateOrder(formData: FormData) {
  const id = formData.get("id") as string;
  if (!id) return;

  const current = getLiveRow(id);
  if (current && current.inventory > 0) {
    mutateLiveRow(id, { inventory: current.inventory - 1 });
    updateTag(`live-${id}`);
  }

  const stats = getAdminStats();
  mutateAdminStats({
    totalOrders: stats.totalOrders + 1,
    revenue: stats.revenue + Math.round(current?.price ?? 100),
  });
  updateTag("admin-stats");
}

// ─── Reset fetch counters ─────────────────────────────────────────────────────

export async function resetFetchCounters() {
  const { resetCounters } = await import("@/lib/fetch-counter");
  resetCounters();
  // Re-render so the zeroed counters show; cached entries are left alone.
  refresh();
}
