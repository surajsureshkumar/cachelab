// Core data-fetching functions — the single source of truth for all three
// caching strategies. No caching logic lives here; it's applied by callers.
//
// Each function logs to the fetch counter and adds a realistic artificial delay
// so timing differences between strategies are visible in the metrics panel.

import { PRODUCTS, getLiveRow, getOrCreateUserProfile, getAdminStats } from "./db";
import { increment, incrementProductFetch } from "./fetch-counter";

function delay(ms: number) {
  return new Promise<void>((resolve) => setTimeout(resolve, ms));
}

// ─── Products ────────────────────────────────────────────────────────────────

export async function fetchProducts() {
  await delay(800);
  increment("getProducts");
  return PRODUCTS;
}

export async function fetchProductById(id: string) {
  await delay(600);
  increment("getProductById");
  return PRODUCTS.find((p) => p.id === id) ?? null;
}

// ─── Live pricing + inventory (volatile — changes every ~10s) ─────────────────

export async function fetchLiveData(id: string) {
  await delay(200);
  increment("getLiveData");
  incrementProductFetch(id);
  return getLiveRow(id) ?? null;
}

// ─── User-specific data ───────────────────────────────────────────────────────

// userId and displayName come from Clerk — never cache without a user boundary.
export async function fetchUserProfile(userId: string, displayName: string) {
  await delay(400);
  increment("getUserProfile");
  return getOrCreateUserProfile(userId, displayName);
}

// ─── Admin stats ──────────────────────────────────────────────────────────────

export async function fetchAdminStats() {
  await delay(500);
  increment("getAdminStats");
  return getAdminStats();
}
