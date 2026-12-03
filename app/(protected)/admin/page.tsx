import { Suspense } from "react";
import { MetricsPanel } from "@/components/metrics/MetricsPanel";
import { StrategyTabs } from "@/components/ui/StrategyTabs";
import { PRODUCTS, getLiveRow } from "@/lib/db";
import { getCounters } from "@/lib/fetch-counter";
import {
  updatePrice,
  updatePriceNoRevalidate,
  updateInventory,
  simulateOrder,
  resetFetchCounters,
} from "./actions";

import * as NoCache from "@/lib/strategies/no-cache";
import * as ReactCache from "@/lib/strategies/react-cache";
import * as UseCache from "@/lib/strategies/use-cache";

type SearchParams = Promise<{ strategy?: string }>;

async function fetchAdminStats(strategy: string) {
  const start = Date.now();
  let stats;
  if (strategy === "react-cache") {
    stats = await ReactCache.getAdminStats();
  } else if (strategy === "use-cache") {
    stats = await UseCache.getAdminStats();
  } else {
    stats = await NoCache.getAdminStats();
  }
  return { stats, renderMs: Date.now() - start };
}

// ─── Admin stats card ─────────────────────────────────────────────────────────

function StatCard({ label, value }: Readonly<{ label: string; value: string }>) {
  return (
    <div className="rounded-xl border border-gray-200 bg-white p-4">
      <p className="text-xs text-gray-400 mb-1">{label}</p>
      <p className="text-2xl font-bold text-gray-900">{value}</p>
    </div>
  );
}

// ─── Per-product mutation row ─────────────────────────────────────────────────

function ProductMutationRow({ product }: Readonly<{ product: (typeof PRODUCTS)[0] }>) {
  const live = getLiveRow(product.id);

  return (
    <div className="rounded-xl border border-gray-200 bg-white p-4">
      <div className="flex items-center justify-between mb-3">
        <div>
          <p className="font-medium text-gray-900">{product.name}</p>
          <p className="text-xs text-gray-400">{product.category}</p>
        </div>
        <div className="text-right text-sm">
          <p className="font-bold text-gray-900">${live?.price.toFixed(2) ?? "-"}</p>
          <p className={`text-xs ${(live?.inventory ?? 0) <= 5 ? "text-red-500" : "text-gray-400"}`}>
            {live?.inventory ?? "-"} in stock
          </p>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        {/* Price update - with revalidation */}
        <form action={updatePrice} className="flex gap-2 items-center">
          <input type="hidden" name="id" value={product.id} />
          <input
            type="number"
            name="price"
            step="0.01"
            min="0.01"
            defaultValue={live?.price.toFixed(2)}
            className="w-24 rounded border border-gray-200 px-2 py-1 text-sm text-gray-900 placeholder:text-gray-900"
          />
          <button
            type="submit"
            className="rounded bg-green-600 px-3 py-1 text-xs text-white hover:bg-green-700 transition-colors"
          >
            Set price + revalidate
          </button>
        </form>

        {/* Price update - WITHOUT revalidation (deliberate stale demo) */}
        <form action={updatePriceNoRevalidate} className="flex gap-2 items-center">
          <input type="hidden" name="id" value={product.id} />
          <input
            type="number"
            name="price"
            step="0.01"
            min="0.01"
            defaultValue={live?.price.toFixed(2)}
            className="w-24 rounded border border-gray-200 px-2 py-1 text-sm text-gray-900 placeholder:text-gray-900"
          />
          <button
            type="submit"
            className="rounded bg-amber-500 px-3 py-1 text-xs text-white hover:bg-amber-600 transition-colors"
          >
            Set price - no revalidate ⚠
          </button>
        </form>

        {/* Inventory update */}
        <form action={updateInventory} className="flex gap-2 items-center">
          <input type="hidden" name="id" value={product.id} />
          <input
            type="number"
            name="inventory"
            min="0"
            defaultValue={live?.inventory}
            className="w-24 rounded border border-gray-200 px-2 py-1 text-sm text-gray-900 placeholder:text-gray-900"
          />
          <button
            type="submit"
            className="rounded bg-blue-600 px-3 py-1 text-xs text-white hover:bg-blue-700 transition-colors"
          >
            Set inventory
          </button>
        </form>

        {/* Simulate order */}
        <form action={simulateOrder} className="flex gap-2 items-center">
          <input type="hidden" name="id" value={product.id} />
          <button
            type="submit"
            className="rounded bg-indigo-600 px-3 py-1 text-xs text-white hover:bg-indigo-700 transition-colors"
          >
            Simulate order (−1 stock)
          </button>
        </form>
      </div>
    </div>
  );
}

// ─── Main admin content (all async work inside Suspense) ──────────────────────

async function AdminContent({
  searchParams,
}: Readonly<{ searchParams: SearchParams }>) {
  const { strategy = "none" } = await searchParams;
  const { stats, renderMs } = await fetchAdminStats(strategy);
  const { fetches: counters } = getCounters();
  const secondsSinceMutation = Math.round((Date.now() - stats.lastMutatedAt) / 1000);

  return (
    <div className="flex flex-col gap-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-indigo-600">Admin</h1>
          <p className="text-sm text-indigo-400 mt-1">
            Mutate data here. Switch to /products to see whether the cache reflects the change.
          </p>
        </div>
        <StrategyTabs currentStrategy={strategy} />
      </div>

      <MetricsPanel strategy={strategy} renderMs={renderMs} label="Admin metrics" />

      {/* Admin stats */}
      <div>
        <h2 className="text-sm font-semibold text-gray-500 uppercase tracking-wide mb-3">
          Admin Stats
          {strategy === "use-cache" && (
            <span className="ml-2 text-xs font-normal text-amber-600 normal-case">
              (cached with &quot;minutes&quot; profile - may be stale)
            </span>
          )}
        </h2>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          <StatCard label="Total Orders" value={stats.totalOrders.toLocaleString()} />
          <StatCard label="Revenue" value={`$${stats.revenue.toLocaleString()}`} />
          <StatCard
            label="Last Mutated"
            value={`${secondsSinceMutation}s ago`}
          />
        </div>
      </div>

      {/* Mutation controls */}
      <div>
        <h2 className="text-sm font-semibold text-gray-500 uppercase tracking-wide mb-3">
          Product Mutations
        </h2>
        <div className="rounded-xl border border-amber-200 bg-amber-50 p-3 mb-4 text-sm text-amber-800">
          <strong>How to demo stale data:</strong> Use <span className="font-mono">Set price - no revalidate ⚠</span>{" "}
          on a product, then go to{" "}
          <a href={`/products?strategy=${strategy}`} className="underline font-medium">
            /products?strategy={strategy}
          </a>{" "}
          and compare. Under <strong>use cache</strong> the old price persists.
          Under <strong>no cache</strong> or <strong>react cache()</strong> the new price shows immediately.
        </div>
        <div className="flex flex-col gap-3">
          {PRODUCTS.map((product) => (
            <ProductMutationRow key={product.id} product={product} />
          ))}
        </div>
      </div>

      {/* Fetch counter reset */}
      <div>
        <h2 className="text-sm font-semibold text-gray-500 uppercase tracking-wide mb-3">
          Debug Tools
        </h2>
        <div className="rounded-xl border border-gray-200 bg-white p-4 flex items-center justify-between">
          <div>
            <p className="text-sm font-medium text-gray-700">Fetch Counters</p>
            <p className="text-xs text-gray-400 mt-0.5">
              Total fetches since server start:{" "}
              <strong>{Object.values(counters).reduce((a, b) => a + b, 0)}</strong>
            </p>
          </div>
          <form action={resetFetchCounters}>
            <button
              type="submit"
              className="rounded border border-gray-200 px-4 py-2 text-sm text-gray-600 hover:bg-gray-50 transition-colors"
            >
              Reset counters
            </button>
          </form>
        </div>
      </div>

      {/* Experiment callout */}
      <div className="rounded-xl border border-indigo-100 bg-indigo-50 p-4 text-sm text-indigo-800">
        <strong>Key experiment to run:</strong>
        <ol className="mt-2 space-y-1 list-decimal list-inside">
          <li>Switch strategy to <strong>use cache</strong> above.</li>
          <li>Note the current price of any product.</li>
          <li>Use <strong>Set price - no revalidate ⚠</strong> to change the price.</li>
          <li>Open <a href="/products?strategy=use-cache" className="underline">/products?strategy=use-cache</a> - the OLD price is still shown (stale cache).</li>
          <li>Come back, use <strong>Set price + revalidate</strong> with the same value.</li>
          <li>Refresh /products - the NEW price appears on the first refresh (cache entry expired by updateTag).</li>
        </ol>
      </div>
    </div>
  );
}

export default function AdminPage({
  searchParams,
}: Readonly<{ searchParams: SearchParams }>) {
  return (
    <Suspense fallback={<div className="h-64 animate-pulse rounded-xl bg-gray-100" />}>
      <AdminContent searchParams={searchParams} />
    </Suspense>
  );
}
