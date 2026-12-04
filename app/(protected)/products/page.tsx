import { Suspense } from "react";
import { MetricsPanel } from "@/components/metrics/MetricsPanel";
import { ProductCard } from "@/components/products/ProductCard";
import { StrategyTabs } from "@/components/ui/StrategyTabs";

import * as NoCache from "@/lib/strategies/no-cache";
import * as ReactCache from "@/lib/strategies/react-cache";
import * as UseCache from "@/lib/strategies/use-cache";
import { PRODUCTS } from "@/lib/db";
import { getProductFetchCount, getProductCallCount, getProductCallLog, getTotals, recordRequest, getRequestHistory, type RequestRecord } from "@/lib/fetch-counter";

type SearchParams = Promise<{ strategy?: string }>;

const STRATEGY_BADGE: Record<string, string> = {
  none: "bg-red-100 text-red-700",
  "react-cache": "bg-blue-100 text-blue-700",
  "use-cache": "bg-green-100 text-green-700",
};

const STRATEGY_LABEL: Record<string, string> = {
  none: "No Cache",
  "react-cache": "React cache()",
  "use-cache": "use cache",
};

function LoadTimeHistory({ history }: Readonly<{ history: readonly RequestRecord[] }>) {
  if (history.length === 0) return null;
  return (
    <div className="rounded-xl border border-gray-200 bg-white overflow-hidden">
      <div className="border-b border-gray-100 px-4 py-3">
        <h2 className="text-sm font-semibold text-gray-700">Initial vs Repeat Navigation</h2>
        <p className="text-xs text-gray-400 mt-0.5">Each row is one page load. Compare first visit (cold cache) vs subsequent visits.</p>
      </div>
      <div className="overflow-x-auto">
        <table className="w-full text-xs">
          <thead>
            <tr className="border-b border-gray-100 bg-gray-50">
              <th className="px-4 py-2 text-left font-medium text-gray-400">#</th>
              <th className="px-4 py-2 text-left font-medium text-gray-400">Strategy</th>
              <th className="px-4 py-2 text-right font-medium text-gray-400">Render</th>
              <th className="px-4 py-2 text-right font-medium text-gray-400">Calls</th>
              <th className="px-4 py-2 text-right font-medium text-gray-400">Fetches</th>
              <th className="px-4 py-2 text-right font-medium text-gray-400">Hits</th>
              <th className="px-4 py-2 text-right font-medium text-gray-400">Hit rate</th>
              <th className="px-4 py-2 text-left font-medium text-gray-400">Load type</th>
            </tr>
          </thead>
          <tbody>
            {history.map((r, i) => {
              const hits = r.calls - r.fetches;
              const hitRate = r.calls > 0 ? Math.round((hits / r.calls) * 100) : 0;
              const isCold = hitRate === 0;
              const isFirst = i === 0;
              const loadLabel = isFirst ? "first load" : isCold ? "repeat (cold)" : hits === r.calls ? "repeat (full hit)" : "repeat (partial)";
              const loadColor = isCold ? "text-red-600" : hits === r.calls ? "text-green-600" : "text-amber-600";
              return (
                <tr key={`${r.ts}-${i}`} className="border-b border-gray-50 hover:bg-gray-50 transition-colors">
                  <td className="px-4 py-2 font-mono text-gray-300">{i + 1}</td>
                  <td className="px-4 py-2">
                    <span className={`rounded px-1.5 py-0.5 font-medium ${STRATEGY_BADGE[r.strategy] ?? "bg-gray-100 text-gray-600"}`}>
                      {STRATEGY_LABEL[r.strategy] ?? r.strategy}
                    </span>
                  </td>
                  <td className="px-4 py-2 text-right font-mono text-gray-700">{r.renderMs}ms</td>
                  <td className="px-4 py-2 text-right text-gray-500">{r.calls}</td>
                  <td className="px-4 py-2 text-right text-red-500">{r.fetches}</td>
                  <td className="px-4 py-2 text-right text-green-600">{hits}</td>
                  <td className="px-4 py-2 text-right font-medium text-gray-700">{hitRate}%</td>
                  <td className={`px-4 py-2 font-medium ${loadColor}`}>{loadLabel}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <div className="px-4 py-2.5 bg-gray-50 border-t border-gray-100">
        <p className="text-xs text-gray-400">Showing history for the current strategy only. Reset counters to clear and start fresh.</p>
      </div>
    </div>
  );
}

function strategyModule(strategy: string) {
  if (strategy === "react-cache") return ReactCache;
  if (strategy === "use-cache") return UseCache;
  return NoCache;
}

async function fetchForStrategy(strategy: string) {
  const start = Date.now();
  const S = strategyModule(strategy);
  // getProducts() is called twice in the same request on purpose: once for the
  // product grid and once for the catalog summary in the header - two parts of
  // the page that need the same data. No Cache fetches twice, React cache()
  // fetches once and serves the second call as a hit, use cache serves both
  // from the persistent cache once it is warm.
  const [products, catalog] = await Promise.all([S.getProducts(), S.getProducts()]);
  const live = await Promise.all(PRODUCTS.map((p) => S.getLiveData(p.id)));
  const end = Date.now();
  return { products, catalog, live, renderMs: end - start, ts: end };
}

// All async work inside Suspense - required with cacheComponents: true.
async function ProductsContent({ searchParams }: Readonly<{ searchParams: SearchParams }>) {
  const { strategy = "none" } = await searchParams;

  const before = getTotals();
  const { products, catalog, live, renderMs, ts } = await fetchForStrategy(strategy);
  const categoryCount = new Set(catalog.map((p) => p.category)).size;
  const after = getTotals();

  recordRequest({
    strategy,
    renderMs,
    calls: after.calls - before.calls,
    fetches: after.fetches - before.fetches,
    ts,
  });

  const history = getRequestHistory().filter((r) => r.strategy === strategy);

  const liveById = Object.fromEntries(live.filter(Boolean).map((l) => [l!.id, l!]));

  return (
    <div className="flex flex-col gap-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-indigo-600">Products</h1>
          <p className="text-sm text-indigo-400 mt-1">Prices and inventory update every ~10s. Watch how staleness differs per strategy.</p>
          <p className="text-xs text-gray-400 mt-1">
            Catalog: {catalog.length} products in {categoryCount} categories (a second getProducts() call in this request - see the Products tile below)
          </p>
        </div>
        <StrategyTabs currentStrategy={strategy} />
      </div>

      <MetricsPanel strategy={strategy} renderMs={renderMs} label="Products page metrics" />

      <LoadTimeHistory history={history} />

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {products.map((product) => (
          <ProductCard
            key={product.id}
            product={product}
            live={liveById[product.id] ?? null}
            calls={getProductCallCount(product.id)}
            fetches={getProductFetchCount(product.id)}
            log={getProductCallLog(product.id)}
          />
        ))}
      </div>
    </div>
  );
}

export default function ProductsPage({ searchParams }: Readonly<{ searchParams: SearchParams }>) {
  return (
    <Suspense fallback={<div className="h-64 animate-pulse rounded-xl bg-gray-100" />}>
      <ProductsContent searchParams={searchParams} />
    </Suspense>
  );
}
