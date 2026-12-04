// Server-side fetch counter — persists for the lifetime of the server process.
// Two layers:
//   - counts      = data layer calls (cache misses — the actual DB/network hit)
//   - callCounts  = strategy layer calls (every time a page/component calls a strategy fn)
// Cache hits = callCounts[key] - counts[key]

export type CounterKey =
  | "getProducts"
  | "getProductById"
  | "getLiveData"
  | "getUserProfile"
  | "getAdminStats";

const counts: Record<CounterKey, number> = {
  getProducts: 0,
  getProductById: 0,
  getLiveData: 0,
  getUserProfile: 0,
  getAdminStats: 0,
};

const callCounts: Record<CounterKey, number> = {
  getProducts: 0,
  getProductById: 0,
  getLiveData: 0,
  getUserProfile: 0,
  getAdminStats: 0,
};

/** Called inside data.ts — fires only when data is actually fetched (cache miss). */
export function increment(key: CounterKey) {
  counts[key]++;
}

/** Called in strategy wrappers — fires on every invocation, cached or not. */
export function incrementCall(key: CounterKey) {
  callCounts[key]++;
}

// ─── Per-product fetch tracking ───────────────────────────────────────────────
// Separate counter per product ID so concurrent Promise.all calls stay accurate.

const productFetchCounts = new Map<string, number>();

export function incrementProductFetch(productId: string) {
  productFetchCounts.set(productId, (productFetchCounts.get(productId) ?? 0) + 1);
}

export function getProductFetchCount(productId: string): number {
  return productFetchCounts.get(productId) ?? 0;
}

// ─── Per-product call log (for history modal) ─────────────────────────────────
// The log keeps only the last MAX_LOG entries (for the chart and table).
// productCallCounts is the uncapped total, so it stays comparable with
// productFetchCounts. Never use log.length as the call count: once the log is
// capped, calls would fall behind fetches and hits would go negative.

export type ProductCallEntry = {
  ts: number;
  hit: boolean;
};

const productCallLog = new Map<string, ProductCallEntry[]>();
const productCallCounts = new Map<string, number>();
const MAX_LOG = 100;

export function logProductCall(productId: string, hit: boolean) {
  productCallCounts.set(productId, (productCallCounts.get(productId) ?? 0) + 1);
  const log = productCallLog.get(productId) ?? [];
  log.push({ ts: Date.now(), hit });
  if (log.length > MAX_LOG) log.shift();
  productCallLog.set(productId, log);
}

export function getProductCallLog(productId: string): readonly ProductCallEntry[] {
  return productCallLog.get(productId) ?? [];
}

export function getProductCallCount(productId: string): number {
  return productCallCounts.get(productId) ?? 0;
}

export function getCounters() {
  return {
    fetches: { ...counts } as Readonly<Record<CounterKey, number>>,
    calls: { ...callCounts } as Readonly<Record<CounterKey, number>>,
  };
}

export function getTotals() {
  const keys = Object.keys(counts) as CounterKey[];
  return {
    calls: keys.reduce((s, k) => s + callCounts[k], 0),
    fetches: keys.reduce((s, k) => s + counts[k], 0),
  };
}

// ─── Per-request history (for Initial vs Repeat Navigation comparison) ────────

export type RequestRecord = {
  strategy: string;
  renderMs: number;
  calls: number;
  fetches: number;
  ts: number;
};

const requestHistory: RequestRecord[] = [];
const MAX_REQUEST_HISTORY = 20;

export function recordRequest(record: RequestRecord) {
  requestHistory.push(record);
  if (requestHistory.length > MAX_REQUEST_HISTORY) requestHistory.shift();
}

export function getRequestHistory(): readonly RequestRecord[] {
  return [...requestHistory];
}

export function resetCounters() {
  (Object.keys(counts) as CounterKey[]).forEach((k) => {
    counts[k] = 0;
    callCounts[k] = 0;
  });
  productFetchCounts.clear();
  productCallLog.clear();
  productCallCounts.clear();
  requestHistory.length = 0;
}
