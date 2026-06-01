import { Suspense } from "react";
import { notFound } from "next/navigation";
import Link from "next/link";
import { MetricsPanel } from "@/components/metrics/MetricsPanel";
import { StrategyTabs } from "@/components/ui/StrategyTabs";

import * as NoCache from "@/lib/strategies/no-cache";
import * as ReactCache from "@/lib/strategies/react-cache";
import * as UseCache from "@/lib/strategies/use-cache";
import { PRODUCTS } from "@/lib/db";
import type { Product, LiveData } from "@/lib/db";

type Params = Promise<{ id: string }>;
type SearchParams = Promise<{ strategy?: string }>;

// Tell Next.js which paths exist - required with cacheComponents: true.
// All requests are still rendered on-demand; this just prevents the
// "must return at least one result" build error.
export async function generateStaticParams() {
  return PRODUCTS.map((p) => ({ id: p.id }));
}

async function fetchForStrategy(strategy: string, id: string) {
  const start = Date.now();
  let product, live;
  if (strategy === "react-cache") {
    [product, live] = await Promise.all([
      ReactCache.getProductById(id),
      ReactCache.getLiveData(id),
    ]);
  } else if (strategy === "use-cache") {
    [product, live] = await Promise.all([
      UseCache.getProductById(id),
      UseCache.getLiveData(id),
    ]);
  } else {
    [product, live] = await Promise.all([
      NoCache.getProductById(id),
      NoCache.getLiveData(id),
    ]);
  }
  const renderMs = Date.now() - start;
  const isStale = live ? Date.now() - live.lastUpdated > 10_000 : false;
  return { product, live, renderMs, isStale };
}

function ProductLayout({
  product,
  live,
  isStale,
}: Readonly<{ product: Product; live: LiveData | null; isStale: boolean }>) {
  return (
    <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
      <div className="rounded-xl border border-gray-200 bg-white p-6">
        <h2 className="font-semibold text-gray-700 mb-2">Product Info</h2>
        <p className="text-gray-600 mb-4">{product.description}</p>
        <p className="text-sm text-gray-400">Base price: ${product.basePrice.toFixed(2)}</p>
        <p className="text-xs text-gray-300 mt-1">
          Static data - same under all strategies. Safe to cache forever.
        </p>
      </div>

      <div className="rounded-xl border border-gray-200 bg-white p-6">
        <div className="flex items-center justify-between mb-2">
          <h2 className="font-semibold text-gray-700">Live Pricing</h2>
          {isStale && (
            <span className="text-xs bg-amber-100 text-amber-700 border border-amber-200 rounded px-2 py-0.5">
              ⚠ stale data
            </span>
          )}
        </div>
        {live ? (
          <>
            <p className="text-3xl font-bold text-gray-900 mb-1">${live.price.toFixed(2)}</p>
            <p className={`text-sm mb-4 ${live.inventory <= 5 ? "text-red-600 font-medium" : "text-gray-500"}`}>
              {live.inventory} units in stock{live.inventory <= 5 && " - low stock!"}
            </p>
            <p className="text-xs text-gray-300">
              Live data from {new Date(live.lastUpdated).toLocaleTimeString()}
            </p>
            <p className="text-xs text-gray-300 mt-0.5">
              Drifts ±3% every 10s. Under <strong>use cache</strong>, this may be stale.
            </p>
          </>
        ) : (
          <p className="text-gray-400">Pricing unavailable</p>
        )}
      </div>
    </div>
  );
}

// All async work is inside this component, which lives inside Suspense.
// With cacheComponents: true, this is required - dynamic params ([id]) and
// uncached fetches cannot be awaited at the page level outside Suspense.
async function ProductDetailContent({
  params,
  searchParams,
}: Readonly<{ params: Params; searchParams: SearchParams }>) {
  const { id } = await params;
  const { strategy = "none" } = await searchParams;
  const { product, live, renderMs, isStale } = await fetchForStrategy(strategy, id);

  if (!product) notFound();

  return (
    <div className="flex flex-col gap-6">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-3">
          <Link href={`/products?strategy=${strategy}`} className="text-sm text-gray-400 hover:text-gray-600">
            ← Products
          </Link>
          <h1 className="text-2xl font-bold text-indigo-600">{product.name}</h1>
          <span className="text-xs font-medium text-indigo-600 uppercase tracking-wide">
            {product.category}
          </span>
        </div>
        <StrategyTabs currentStrategy={strategy} />
      </div>
      <MetricsPanel strategy={strategy} renderMs={renderMs} label="Product detail metrics" />
      <ProductLayout product={product} live={live} isStale={isStale} />
    </div>
  );
}

export default function ProductDetailPage({
  params,
  searchParams,
}: Readonly<{ params: Params; searchParams: SearchParams }>) {
  return (
    <Suspense fallback={<div className="h-64 animate-pulse rounded-xl bg-gray-100" />}>
      <ProductDetailContent params={params} searchParams={searchParams} />
    </Suspense>
  );
}
