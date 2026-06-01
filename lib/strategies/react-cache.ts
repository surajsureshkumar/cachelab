// Strategy B: React cache().
// Deduplicates calls within a single request/render cycle.
// Does NOT persist across requests — every new request starts cold.
// Best for eliminating duplicate calls from sibling server components.

import { cache } from "react";
import { incrementCall, getProductFetchCount, logProductCall } from "../fetch-counter";
import {
  fetchProducts,
  fetchProductById,
  fetchLiveData,
  fetchUserProfile,
  fetchAdminStats,
} from "../data";

const _getProducts = cache(fetchProducts);
export async function getProducts() {
  incrementCall("getProducts");
  return _getProducts();
}

const _getProductById = cache(fetchProductById);
export async function getProductById(id: string) {
  incrementCall("getProductById");
  return _getProductById(id);
}

const _getLiveData = cache(fetchLiveData);
export async function getLiveData(id: string) {
  incrementCall("getLiveData");
  const before = getProductFetchCount(id);
  const result = await _getLiveData(id);
  logProductCall(id, getProductFetchCount(id) === before);
  return result;
}

const _getUserProfile = cache(fetchUserProfile);
export async function getUserProfile(userId: string, displayName: string) {
  incrementCall("getUserProfile");
  return _getUserProfile(userId, displayName);
}

const _getAdminStats = cache(fetchAdminStats);
export async function getAdminStats() {
  incrementCall("getAdminStats");
  return _getAdminStats();
}
