import { getCounters } from "@/lib/fetch-counter";
import { resetFetchCounters } from "@/app/actions";
import { RenderedAt } from "./RenderedAt";

type Props = {
  strategy: string;
  renderMs: number;
  label?: string;
};

const STRATEGY_META: Record<string, { label: string; badge: string; description: string }> = {
  none: {
    label: "No Cache",
    badge: "bg-red-100 text-red-700 border-red-200",
    description: "Every render fetches fresh - no deduplication, no persistence.",
  },
  "react-cache": {
    label: "React cache()",
    badge: "bg-blue-100 text-blue-700 border-blue-200",
    description: "Deduplicates calls within this request. Resets on next request.",
  },
  "use-cache": {
    label: "use cache",
    badge: "bg-green-100 text-green-700 border-green-200",
    description: "Persists across requests. Stale data possible until revalidation.",
  },
};

const COUNTER_LABELS: Record<string, string> = {
  getProducts: "Products",
  getProductById: "Product Detail",
  getLiveData: "Live Data",
  getUserProfile: "User Profile",
  getAdminStats: "Admin Stats",
};

export async function MetricsPanel({ strategy, renderMs, label }: Readonly<Props>) {
  const { fetches, calls } = getCounters();
  const meta = STRATEGY_META[strategy] ?? STRATEGY_META["none"];

  const keys = Object.keys(fetches) as (keyof typeof fetches)[];
  const totalCalls = keys.reduce((s, k) => s + calls[k], 0);
  const totalFetches = keys.reduce((s, k) => s + fetches[k], 0);
  const totalHits = totalCalls - totalFetches;

  return (
    <div className="rounded-xl border border-gray-200 bg-gray-50 p-4 text-sm">
      <div className="mb-3 flex items-center justify-between flex-wrap gap-2">
        <div className="flex items-center gap-2">
          <span className="font-medium text-gray-700">{label ?? "Metrics"}</span>
          <span className={`rounded border px-2 py-0.5 text-xs font-medium ${meta.badge}`}>
            {meta.label}
          </span>
        </div>
        <div className="flex items-center gap-3">
          <RenderedAt />
          <form action={resetFetchCounters}>
            <button
              type="submit"
              className="rounded border border-gray-300 px-2 py-0.5 text-xs text-gray-500 hover:bg-white transition-colors"
            >
              Reset counters
            </button>
          </form>
        </div>
      </div>

      <p className="mb-3 text-xs text-gray-500">{meta.description}</p>

      {/* Summary row */}
      <div className="mb-3 flex gap-3 text-xs">
        <span className="rounded bg-gray-200 px-2 py-0.5 text-gray-600">
          {totalCalls} total calls
        </span>
        <span className="rounded bg-red-100 px-2 py-0.5 text-red-700">
          {totalFetches} fetches (misses)
        </span>
        <span className={`rounded px-2 py-0.5 ${totalHits > 0 ? "bg-green-100 text-green-700" : "bg-gray-100 text-gray-400"}`}>
          {totalHits} cache hits
        </span>
      </div>

      {/* Per-function breakdown */}
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-6">
        {keys.map((key) => {
          const c = calls[key];
          const f = fetches[key];
          const h = c - f;
          const hitRate = c > 0 ? Math.round((h / c) * 100) : 0;
          return (
            <div key={key} className="rounded-lg border border-gray-200 bg-white px-3 py-2">
              <p className="text-xs text-gray-400 truncate mb-1">{COUNTER_LABELS[key] ?? key}</p>
              <p className="text-base font-bold text-gray-800">{c} <span className="text-xs font-normal text-gray-400">calls</span></p>
              <p className="text-xs text-red-600">{f} fetched</p>
              <p className={`text-xs ${h > 0 ? "text-green-600" : "text-gray-300"}`}>
                {h} hits {c > 0 && <span className="text-gray-400">({hitRate}%)</span>}
              </p>
            </div>
          );
        })}
        <div className="rounded-lg border border-indigo-100 bg-indigo-50 px-3 py-2">
          <p className="text-xs text-indigo-400">render time</p>
          <p className="text-lg font-bold text-indigo-700">{renderMs}ms</p>
          <p className="text-xs text-indigo-400">this request</p>
        </div>
      </div>
    </div>
  );
}
