// Strategy C: Next.js "use cache" directive.
// Persists cached results across requests for the configured lifetime.
// cacheLife controls how long; cacheTag enables explicit invalidation.
//
// Built-in cacheLife profiles (stale / revalidate / expire):
//   "seconds"  →  30s / 1s  / 60s
//   "minutes"  →  5m  / 1m  / 1h
//   "hours"    →  5m  / 1h  / 24h
//   "days"     →  5m  / 24h / 7d
//
// Next's default in-memory cache handler drops an entry once it is older than
// its `revalidate` time, not its `expire` time. On a single self-hosted server
// that means "seconds" keeps an entry for ~1s, "minutes" for ~60s and "hours"
// for ~1h; after that the next call is a blocking miss.
//
// incrementCall is called in the outer wrapper (always runs).
// increment (in data.ts) only runs on a real cache miss.

import { cacheLife, cacheTag } from "next/cache";
import { incrementCall, getProductFetchCount, logProductCall } from "../fetch-counter";
import { fetchProducts, fetchProductById, fetchLiveData, fetchUserProfile, fetchAdminStats } from "../data";

async function _getProducts() {
  "use cache";
  cacheLife("hours");
  cacheTag("products");
  return fetchProducts();
}
export async function getProducts() {
  incrementCall("getProducts");
  return _getProducts();
}

async function _getProductById(id: string) {
  "use cache";
  cacheLife("hours");
  cacheTag("products", `product-${id}`);
  return fetchProductById(id);
}
export async function getProductById(id: string) {
  incrementCall("getProductById");
  return _getProductById(id);
}

async function _getLiveData(id: string) {
  "use cache";
  cacheLife("hours");
  cacheTag(`live-${id}`);
  return fetchLiveData(id);
}
export async function getLiveData(id: string) {
  incrementCall("getLiveData");
  const before = getProductFetchCount(id);
  const result = await _getLiveData(id);
  logProductCall(id, getProductFetchCount(id) === before);
  return result;
}

// "minutes", not "seconds": with the default handler a "seconds" entry is
// dropped after ~1s, so almost every Dashboard reload was a miss.
async function _getUserProfile(userId: string, displayName: string) {
  "use cache";
  cacheLife("minutes");
  cacheTag(`user-${userId}`);
  return fetchUserProfile(userId, displayName);
}
export async function getUserProfile(userId: string, displayName: string) {
  incrementCall("getUserProfile");
  return _getUserProfile(userId, displayName);
}

async function _getAdminStats() {
  "use cache";
  cacheLife("minutes");
  cacheTag("admin-stats");
  return fetchAdminStats();
}
export async function getAdminStats() {
  incrementCall("getAdminStats");
  return _getAdminStats();
}
