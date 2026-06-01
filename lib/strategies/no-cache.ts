// No caching.
// Every call goes straight through to the data layer, no deduplication,
// no persistence. Safest for freshness, most expensive for repeated work.
// All calls are misses by definition: hits = 0.

import { incrementCall, getProductFetchCount, logProductCall } from "../fetch-counter";
import {
  fetchProducts,
  fetchProductById,
  fetchLiveData,
  fetchUserProfile,
  fetchAdminStats,
} from "../data";

export async function getProducts() {
  incrementCall("getProducts");
  return fetchProducts();
}

export async function getProductById(id: string) {
  incrementCall("getProductById");
  return fetchProductById(id);
}

export async function getLiveData(id: string) {
  incrementCall("getLiveData");
  const before = getProductFetchCount(id);
  const result = await fetchLiveData(id);
  logProductCall(id, getProductFetchCount(id) === before);
  return result;
}

export async function getUserProfile(userId: string, displayName: string) {
  incrementCall("getUserProfile");
  return fetchUserProfile(userId, displayName);
}

export async function getAdminStats() {
  incrementCall("getAdminStats");
  return fetchAdminStats();
}
