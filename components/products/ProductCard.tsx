import type { Product, LiveData } from "@/lib/db";
import { CacheHistoryModal } from "./CacheHistoryModal";
import type { LogEntry } from "./CacheHistoryModal";

type Props = {
  product: Product;
  live: LiveData | null;
  calls: number;
  fetches: number;
  log: readonly LogEntry[];
};

export function ProductCard({ product, live, calls, fetches, log }: Readonly<Props>) {
  const freshnessAge = live ? Date.now() - live.lastUpdated : null;
  const isStale = freshnessAge !== null && freshnessAge > 10_000;
  const hits = calls - fetches;
  const hitRate = calls > 0 ? Math.round((hits / calls) * 100) : 0;

  return (
    <div className="rounded-xl border border-gray-200 bg-white p-4 shadow-sm flex flex-col gap-3">
      <div>
        <span className="text-xs font-medium text-indigo-600 uppercase tracking-wide">
          {product.category}
        </span>
        <h3 className="mt-0.5 font-semibold text-gray-900">{product.name}</h3>
        <p className="text-sm text-gray-500">{product.description}</p>
      </div>

      <div className="flex items-end justify-between mt-auto">
        <div>
          {live ? (
            <>
              <p className="text-xl font-bold text-gray-900">${live.price.toFixed(2)}</p>
              <p className={`text-xs mt-0.5 ${live.inventory <= 5 ? "text-red-600" : "text-gray-400"}`}>
                {live.inventory} in stock
              </p>
            </>
          ) : (
            <p className="text-sm text-gray-400">Price unavailable</p>
          )}
        </div>

        {isStale && (
          <span className="text-xs bg-amber-100 text-amber-700 border border-amber-200 rounded px-2 py-0.5">
            ⚠ stale
          </span>
        )}
      </div>

      {live && (
        <p className="text-xs text-gray-300">
          live data from {new Date(live.lastUpdated).toLocaleTimeString()}
        </p>
      )}

      {/* Per-product cache stats */}
      <div className="border-t border-gray-100 pt-2 mt-1">
        <div className="grid grid-cols-3 gap-1 text-center mb-2">
          <div>
            <p className="text-sm font-bold text-gray-700">{calls}</p>
            <p className="text-xs text-gray-400">calls</p>
          </div>
          <div>
            <p className="text-sm font-bold text-red-600">{fetches}</p>
            <p className="text-xs text-gray-400">fetched</p>
          </div>
          <div>
            <p className={`text-sm font-bold ${hits > 0 ? "text-green-600" : "text-gray-300"}`}>
              {hitRate}%
            </p>
            <p className="text-xs text-gray-400">hit rate</p>
          </div>
        </div>
        <CacheHistoryModal
          productName={product.name}
          productId={product.id}
          log={log}
          calls={calls}
          fetches={fetches}
        />
      </div>
    </div>
  );
}
