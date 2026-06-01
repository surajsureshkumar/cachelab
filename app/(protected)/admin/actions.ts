"use server";

import { revalidateTag } from "next/cache";
import { mutateLiveRow, mutateAdminStats, getLiveRow, getAdminStats } from "@/lib/db";


// ─── Price mutation ───────────────────────────────────────────────────────────

export async function updatePrice(formData: FormData) {
  const id = formData.get("id") as string;
  const price = parseFloat(formData.get("price") as string);
  if (!id || isNaN(price) || price <= 0) return;
  mutateLiveRow(id, { price });
  revalidateTag(`live-${id}`, "seconds");
}

// Deliberately skips revalidateTag — demonstrates stale data under use cache.
export async function updatePriceNoRevalidate(formData: FormData) {
  const id = formData.get("id") as string;
  const price = parseFloat(formData.get("price") as string);
  if (!id || isNaN(price) || price <= 0) return;
  mutateLiveRow(id, { price });
  // No revalidateTag — cache is not told about the change.
}

// ─── Inventory mutation ───────────────────────────────────────────────────────

export async function updateInventory(formData: FormData) {
  const id = formData.get("id") as string;
  const inventory = parseInt(formData.get("inventory") as string, 10);
  if (!id || isNaN(inventory) || inventory < 0) return;
  mutateLiveRow(id, { inventory });
  revalidateTag(`live-${id}`, "seconds");
}

// ─── Simulate an order ────────────────────────────────────────────────────────

export async function simulateOrder(formData: FormData) {
  const id = formData.get("id") as string;
  if (!id) return;

  const current = getLiveRow(id);
  if (current && current.inventory > 0) {
    mutateLiveRow(id, { inventory: current.inventory - 1 });
    revalidateTag(`live-${id}`, "seconds");
  }

  const stats = getAdminStats();
  mutateAdminStats({
    totalOrders: stats.totalOrders + 1,
    revenue: stats.revenue + Math.round(current?.price ?? 100),
  });
  revalidateTag("admin-stats", "minutes");
}

// ─── Reset fetch counters ─────────────────────────────────────────────────────

export async function resetFetchCounters() {
  const { resetCounters } = await import("@/lib/fetch-counter");
  resetCounters();
}
