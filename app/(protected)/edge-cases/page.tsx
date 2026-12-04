import { Suspense } from "react";
import { auth, currentUser } from "@clerk/nextjs/server";
import { StrategyTabs } from "@/components/ui/StrategyTabs";
import { PRODUCTS, getLiveRow, getOrCreateUserProfile } from "@/lib/db";
import { getCounters } from "@/lib/fetch-counter";
import { cookies, headers } from "next/headers";
import { cacheLife, cacheTag } from "next/cache";
import { getFeatureFlags } from "@/lib/feature-flags";
import { getCurrentUser, setCurrentUser } from "@/lib/current-user";
import { getCurrentCategory, setCurrentCategory } from "@/lib/current-filter";
import { toggleFlag, toggleFlagAndRevalidate, clearBrokenProfileCache, clearBrokenRoleCache, clearBrokenProductsCache } from "./actions";

import * as NoCache from "@/lib/strategies/no-cache";
import * as ReactCacheStrategy from "@/lib/strategies/react-cache";
import * as UseCache from "@/lib/strategies/use-cache";

type SearchParams = Promise<{ strategy?: string; category?: string }>;

// ─── Shared helpers ───────────────────────────────────────────────────────────

function ExperimentCard({
  number,
  title,
  risk,
  what,
  learning,
  children,
}: Readonly<{
  number: number;
  title: string;
  risk: "data-leak" | "staleness" | "runtime-error" | "dedup" | "invalidation";
  what: string;
  learning: string;
  children: React.ReactNode;
}>) {
  const riskStyle = {
    "data-leak": "bg-red-100 text-red-700 border-red-200",
    staleness: "bg-amber-100 text-amber-700 border-amber-200",
    "runtime-error": "bg-purple-100 text-purple-700 border-purple-200",
    dedup: "bg-blue-100 text-blue-700 border-blue-200",
    invalidation: "bg-orange-100 text-orange-700 border-orange-200",
  }[risk];

  const riskLabel = {
    "data-leak": "Data Leak",
    staleness: "Staleness",
    "runtime-error": "Runtime Error",
    dedup: "Deduplication",
    invalidation: "Invalidation",
  }[risk];

  return (
    <div className="rounded-xl border border-gray-200 bg-white overflow-hidden">
      <div className="border-b border-gray-100 px-5 py-4 flex items-start justify-between gap-4">
        <div className="flex items-start gap-3">
          <span className="text-sm font-mono text-gray-300 mt-0.5">#{number}</span>
          <div>
            <h2 className="font-semibold text-gray-900">{title}</h2>
            <p className="text-xs text-gray-500 mt-0.5">{what}</p>
          </div>
        </div>
        <span className={`shrink-0 rounded border px-2 py-0.5 text-xs font-medium ${riskStyle}`}>{riskLabel}</span>
      </div>
      <div className="px-5 py-4">{children}</div>
      <div className="border-t border-gray-100 bg-gray-50 px-5 py-3">
        <p className="text-xs text-gray-500">
          <strong className="text-gray-700">Key learning:</strong> {learning}
        </p>
      </div>
    </div>
  );
}

function ResultRow({ label, value, highlight }: Readonly<{ label: string; value: string; highlight?: "good" | "bad" | "neutral" }>) {
  const color =
    highlight === "good"
      ? "text-green-700 bg-green-50 border-green-200"
      : highlight === "bad"
        ? "text-red-700 bg-red-50 border-red-200"
        : "text-gray-700 bg-gray-50 border-gray-200";
  return (
    <div className="flex items-center justify-between text-sm">
      <span className="text-gray-500">{label}</span>
      <span className={`rounded border px-2 py-0.5 text-xs font-medium ${color}`}>{value}</span>
    </div>
  );
}

// ─── Edge Case 1: Sibling deduplication ──────────────────────────────────────
// Two components on the same page both call getProducts().
// react cache() dedupes within the request; no-cache calls it twice.

async function SiblingA({ strategy }: Readonly<{ strategy: string }>) {
  if (strategy === "react-cache") await ReactCacheStrategy.getProducts();
  else if (strategy === "use-cache") await UseCache.getProducts();
  else await NoCache.getProducts();
  return <div className="rounded bg-blue-50 border border-blue-100 px-3 py-2 text-xs text-blue-700">Component A rendered</div>;
}

async function SiblingB({ strategy }: Readonly<{ strategy: string }>) {
  if (strategy === "react-cache") await ReactCacheStrategy.getProducts();
  else if (strategy === "use-cache") await UseCache.getProducts();
  else await NoCache.getProducts();
  return <div className="rounded bg-indigo-50 border border-indigo-100 px-3 py-2 text-xs text-indigo-700">Component B rendered</div>;
}

async function DedupExperiment({ strategy }: Readonly<{ strategy: string }>) {
  const before = getCounters().fetches.getProducts;
  await Promise.all([
    strategy === "react-cache" ? ReactCacheStrategy.getProducts() : strategy === "use-cache" ? UseCache.getProducts() : NoCache.getProducts(),
    strategy === "react-cache" ? ReactCacheStrategy.getProducts() : strategy === "use-cache" ? UseCache.getProducts() : NoCache.getProducts(),
  ]);
  const calls = getCounters().fetches.getProducts - before;

  return (
    <div className="flex flex-col gap-3">
      <div className="flex gap-2">
        <Suspense>
          <SiblingA strategy={strategy} />
        </Suspense>
        <Suspense>
          <SiblingB strategy={strategy} />
        </Suspense>
      </div>
      <div className="flex flex-col gap-1.5">
        <ResultRow label="getProducts() calls this render" value={`${calls} call${calls !== 1 ? "s" : ""}`} highlight={calls <= 1 ? "good" : "bad"} />
        <ResultRow
          label="Expected under this strategy"
          value={strategy === "react-cache" ? "1 (deduped)" : strategy === "use-cache" ? "0 (from cache)" : "2 (no dedup)"}
          highlight="neutral"
        />
      </div>
    </div>
  );
}

// ─── Edge Case 2: Search param missing from the cache key ────────────────────
// Both panels use "use cache" whatever strategy is selected; the difference is
// how the category reaches the cached function.

function productsInCategory(category: string) {
  return PRODUCTS.filter((p) => !category || p.category.toLowerCase() === category.toLowerCase());
}

// BAD: reads the category from shared server state instead of taking it as an
// argument. The cache key has no category in it, so the first category requested
// is cached and returned for every URL until the entry is cleared or expires.
async function getBrokenFilteredProducts() {
  "use cache";
  cacheLife("hours");
  cacheTag("edge-bad-products");
  const category = getCurrentCategory(); // NOT an argument → not part of the cache key
  return { cachedFor: category, products: productsInCategory(category), cachedAt: Date.now() };
}

// GOOD: category is an argument, so each category gets its own cache entry.
async function getFilteredProducts(category: string) {
  "use cache";
  cacheLife("hours");
  cacheTag("edge-products-by-category");
  return { cachedFor: category, products: productsInCategory(category), cachedAt: Date.now() };
}

function formatTime(ts: number) {
  return new Date(ts).toLocaleTimeString("en-GB");
}

async function SearchParamsExperiment({ strategy, category }: Readonly<{ strategy: string; category: string }>) {
  const expected = productsInCategory(category);
  const broken = await getBrokenFilteredProducts();
  const correct = await getFilteredProducts(category);
  const brokenIsRight = broken.cachedFor === category;
  const label = (c: string) => c || "all";

  return (
    <div className="flex flex-col gap-3">
      <p className="text-xs text-gray-500">
        Active filter: <strong>{label(category)}</strong> ({expected.length} product{expected.length !== 1 ? "s" : ""}) - try{" "}
        {["", "Audio", "Peripherals", "Accessories", "Video"].map((c) => (
          <a key={c || "all"} href={c ? `?strategy=${strategy}&category=${c}` : `?strategy=${strategy}`} className="underline text-indigo-500 mr-1">
            {label(c)}
          </a>
        ))}
      </p>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <div className={`rounded-lg border p-3 ${brokenIsRight ? "border-gray-200 bg-gray-50" : "border-red-200 bg-red-50"}`}>
          <p className="text-xs font-semibold text-red-700 mb-2">Broken - category read from shared state</p>
          <div className="flex flex-col gap-1.5">
            <ResultRow label="Cached for filter" value={label(broken.cachedFor)} highlight="neutral" />
            <ResultRow label="Products returned" value={`${broken.products.length}`} highlight={brokenIsRight ? "good" : "bad"} />
            <ResultRow
              label="Correct for this URL?"
              value={brokenIsRight ? "yes" : `no - expected ${expected.length} in ${label(category)}`}
              highlight={brokenIsRight ? "good" : "bad"}
            />
            <ResultRow label="Entry created at" value={formatTime(broken.cachedAt)} highlight="neutral" />
          </div>
        </div>

        <div className="rounded-lg border border-green-200 bg-green-50 p-3">
          <p className="text-xs font-semibold text-green-700 mb-2">Correct - category passed as an argument</p>
          <div className="flex flex-col gap-1.5">
            <ResultRow label="Cached for filter" value={label(correct.cachedFor)} highlight="neutral" />
            <ResultRow label="Products returned" value={`${correct.products.length}`} highlight="good" />
            <ResultRow label="Correct for this URL?" value="yes" highlight="good" />
            <ResultRow label="Entry created at" value={formatTime(correct.cachedAt)} highlight="neutral" />
          </div>
        </div>
      </div>

      <p className="text-xs text-gray-500 bg-gray-50 border border-gray-100 rounded p-2">
        Switch filters and come back: the green panel&apos;s &quot;Entry created at&quot; stays the same for a category you&apos;ve already visited (cache hit) and is new for
        one you haven&apos;t (new entry). The red panel keeps one entry for every URL. Both panels use <code>use cache</code> whatever strategy is selected.
      </p>

      <form action={clearBrokenProductsCache}>
        <button
          type="submit"
          className="rounded border border-gray-300 bg-white px-3 py-1.5 text-xs text-gray-600 hover:bg-gray-100 hover:border-gray-400 hover:text-gray-800 active:scale-95 transition-all cursor-pointer"
        >
          Clear broken cache (current filter gets cached)
        </button>
      </form>
    </div>
  );
}

// ─── Edge Case 3: User data leak (no user boundary in cache key) ──────────────

// BAD: reads the user from shared server state instead of taking userId as an
// argument. The cache key has no user in it, so the first visitor's real profile
// is cached and returned to everyone until the entry is cleared or expires.
async function getBrokenCachedProfile() {
  "use cache";
  cacheLife("hours");
  cacheTag("edge-broken-profile");
  const user = getCurrentUser(); // NOT an argument → not part of the cache key
  if (!user) return null;
  const profile = getOrCreateUserProfile(user.userId, user.displayName);
  return {
    userId: user.userId,
    displayName: profile.displayName,
    plan: profile.plan,
    purchaseCount: profile.purchaseCount,
  };
}

async function UserLeakExperiment({ userId, displayName, strategy }: Readonly<{ userId: string; displayName: string; strategy: string }>) {
  const broken = await getBrokenCachedProfile();
  const correct =
    strategy === "react-cache"
      ? await ReactCacheStrategy.getUserProfile(userId, displayName)
      : strategy === "use-cache"
        ? await UseCache.getUserProfile(userId, displayName)
        : await NoCache.getUserProfile(userId, displayName);

  const isYours = broken?.userId === userId;

  return (
    <div className="flex flex-col gap-3">
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <div className="rounded-lg border border-red-200 bg-red-50 p-3">
          <p className="text-xs font-semibold text-red-700 mb-2">Broken - user read from shared state</p>
          {broken ? (
            <div className="space-y-1 text-xs">
              <div className="flex justify-between">
                <span className="text-red-400">Name</span>
                <span className="text-red-700 font-medium">{broken.displayName}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-red-400">Plan</span>
                <span className="text-red-700 font-medium">{broken.plan}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-red-400">Purchases</span>
                <span className="text-red-700 font-medium">{broken.purchaseCount}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-red-400">Cached for user</span>
                <span className="font-mono text-red-700">{broken.userId.slice(0, 20)}...</span>
              </div>
              <div className="flex justify-between">
                <span className="text-red-400">Is this you?</span>
                <span className={`font-medium ${isYours ? "text-green-600" : "text-red-700"}`}>
                  {isYours ? "yes - you were the first visitor" : "no - another user's data leaked to you"}
                </span>
              </div>
            </div>
          ) : (
            <p className="text-xs text-red-500">No user was set when this entry was cached.</p>
          )}
          <p className="text-xs text-red-500 mt-2">Whoever loads this first is cached here and shown to every other user.</p>
        </div>

        <div className="rounded-lg border border-green-200 bg-green-50 p-3">
          <p className="text-xs font-semibold text-green-700 mb-2">Correct - userId in cache key</p>
          <div className="space-y-1 text-xs">
            <div className="flex justify-between">
              <span className="text-green-500">Name</span>
              <span className="text-green-700 font-medium">{correct.displayName}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-green-500">Plan</span>
              <span className="text-green-700 font-medium">{correct.plan}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-green-500">Purchases</span>
              <span className="text-green-700 font-medium">{correct.purchaseCount}</span>
            </div>
          </div>
          <p className="text-xs text-green-500 mt-2">✓ Scoped to your userId - safe</p>
        </div>
      </div>
      <form action={clearBrokenProfileCache}>
        <button
          type="submit"
          className="rounded border border-gray-300 bg-white px-3 py-1.5 text-xs text-gray-600 hover:bg-gray-100 hover:border-gray-400 hover:text-gray-800 active:scale-95 transition-all cursor-pointer"
        >
          Clear broken cache (next visitor gets cached)
        </button>
      </form>
    </div>
  );
}

// ─── Edge Case 4: cookies() inside use cache ──────────────────────────────────
// NOTE: Actually calling cookies() inside "use cache" throws a framework-level
// error that crashes the entire page before any try/catch can intercept it.
// We demonstrate with the real error message + code snippet instead.

async function CookiesInCacheExperiment() {
  const cookieStore = await cookies();
  const theme = cookieStore.get("theme")?.value ?? "(not set)";

  const errorMessage =
    'Route used `cookies()` inside "use cache". Accessing Dynamic data sources inside a cache scope is not supported. If you need this data inside a cached function use `cookies()` outside of the cached function and pass the required dynamic data in as an argument.';

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-col gap-1.5">
        <ResultRow label="cookies() in server component (safe)" value={`theme = ${theme}`} highlight="good" />
        <ResultRow label="cookies() inside use cache" value="throws at runtime" highlight="bad" />
      </div>
      <pre className="rounded bg-red-50 border border-red-100 p-3 text-xs text-red-700 whitespace-pre-wrap overflow-auto">{errorMessage}</pre>
      <div className="rounded bg-gray-50 border border-gray-100 p-3 text-xs text-gray-600">
        <p className="font-semibold mb-1">Code that throws:</p>
        <pre className="font-mono">{`async function getCachedData() {\n  "use cache";\n  const cookieStore = await cookies(); // throws\n  return cookieStore.get("theme")?.value;\n}`}</pre>
      </div>
      <p className="text-xs text-gray-500 bg-gray-50 rounded p-2 border border-gray-100">
        <strong>Safe pattern:</strong> Read <code>cookies()</code> outside the cached function and pass the value as a parameter so it becomes part of the cache key.
      </p>
    </div>
  );
}

// ─── Edge Case 5: headers() inside use cache ─────────────────────────────────
// Same issue as Edge Case 4 -- framework throws before try/catch can intercept.

async function HeadersInCacheExperiment() {
  const headerStore = await headers();
  const userAgent = headerStore.get("user-agent")?.slice(0, 40) ?? "(not set)";

  const errorMessage =
    'Route used `headers()` inside "use cache". Accessing Dynamic data sources inside a cache scope is not supported. If you need this data inside a cached function use `headers()` outside of the cached function and pass the required dynamic data in as an argument.';

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-col gap-1.5">
        <ResultRow label="headers() in server component (safe)" value={`UA: ${userAgent}…`} highlight="good" />
        <ResultRow label="headers() inside use cache" value="throws at runtime" highlight="bad" />
      </div>
      <pre className="rounded bg-red-50 border border-red-100 p-3 text-xs text-red-700 whitespace-pre-wrap overflow-auto">{errorMessage}</pre>
      <div className="rounded bg-gray-50 border border-gray-100 p-3 text-xs text-gray-600">
        <p className="font-semibold mb-1">Code that throws:</p>
        <pre className="font-mono">{`async function getCachedData() {\n  "use cache";\n  const headerStore = await headers(); // throws\n  return headerStore.get("user-agent");\n}`}</pre>
      </div>
      <p className="text-xs text-gray-500 bg-gray-50 rounded p-2 border border-gray-100">
        <strong>Safe pattern:</strong> Read <code>headers()</code> outside the cached function and pass the required value as a plain string argument.
      </p>
    </div>
  );
}

// ─── Edge Case 6: Live data staleness ────────────────────────────────────────

async function StalenessExperiment({ strategy }: Readonly<{ strategy: string }>) {
  const liveRows = await Promise.all(
    PRODUCTS.slice(0, 3).map(async (p) => {
      let row;
      if (strategy === "use-cache") row = await UseCache.getLiveData(p.id);
      else if (strategy === "react-cache") row = await ReactCacheStrategy.getLiveData(p.id);
      else row = await NoCache.getLiveData(p.id);

      const realRow = getLiveRow(p.id);
      const stale = row && realRow ? row.price !== realRow.price || row.inventory !== realRow.inventory : false;

      return { product: p, cached: row, real: realRow, stale };
    }),
  );

  return (
    <div className="flex flex-col gap-2">
      {liveRows.map(({ product, cached, real, stale }) => (
        <div key={product.id} className={`rounded-lg border p-3 ${stale ? "border-amber-200 bg-amber-50" : "border-green-200 bg-green-50"}`}>
          <div className="flex items-center justify-between mb-1">
            <p className="text-xs font-medium text-gray-700">{product.name}</p>
            {stale && <span className="text-xs text-amber-700 font-medium">⚠ stale</span>}
          </div>
          <div className="grid grid-cols-2 gap-2 text-xs">
            <div>
              <p className="text-gray-400 mb-0.5">Cached value</p>
              <p className="font-mono">
                ${cached?.price.toFixed(2)} / {cached?.inventory} stock
              </p>
            </div>
            <div>
              <p className="text-gray-400 mb-0.5">Real DB value</p>
              <p className="font-mono">
                ${real?.price.toFixed(2)} / {real?.inventory} stock
              </p>
            </div>
          </div>
        </div>
      ))}
      {strategy !== "use-cache" && <p className="text-xs text-green-600">✓ No staleness - data is fetched fresh each render.</p>}
      {strategy === "use-cache" && (
        <p className="text-xs text-amber-600">
          Under use cache with the &quot;hours&quot; profile, these values are cached for up to an hour, while the real price drifts every ~10s. Go to Admin and mutate a price
          without revalidating to make staleness obvious.
        </p>
      )}
    </div>
  );
}

// ─── Edge Case 7: Feature flags cached at bake time ──────────────────────────
// A "use cache" function reads feature flags at the moment it first runs.
// Toggling the flag afterward has no effect until the cache is invalidated.

async function getCachedFeatureFlags() {
  "use cache";
  cacheLife("hours");
  cacheTag("feature-flags");
  return getFeatureFlags(); // baked in at cache time
}

async function FeatureFlagsExperiment({ strategy }: Readonly<{ strategy: string }>) {
  const live = getFeatureFlags();
  const cached = strategy === "use-cache" ? await getCachedFeatureFlags() : live;

  const isUseCache = strategy === "use-cache";
  const panelBorder = isUseCache ? "border-amber-200 bg-amber-50" : "border-green-200 bg-green-50";
  const panelLabel = isUseCache ? "text-amber-700" : "text-green-700";
  const panelTitle = isUseCache ? "Cached flag values (may be stale)" : "Fetched fresh (matches live)";
  const spanColor = isUseCache ? "text-amber-600" : "text-green-600";
  const valueColor = isUseCache ? "text-amber-700" : "text-green-700";

  const bannerStale = cached.showBetaBanner !== live.showBetaBanner;
  const pricingStale = cached.enableNewPricing !== live.enableNewPricing;
  const bannerValueColor = bannerStale ? "text-red-600" : valueColor;
  const pricingValueColor = pricingStale ? "text-red-600" : valueColor;

  return (
    <div className="flex flex-col gap-3">
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <div className="rounded-lg border border-gray-200 bg-gray-50 p-3">
          <p className="text-xs font-semibold text-gray-600 mb-2">Live flag values (real-time)</p>
          <div className="space-y-1 text-xs">
            <div className="flex justify-between">
              <span className="text-gray-500">showBetaBanner</span>
              <span className={live.showBetaBanner ? "text-green-600 font-medium" : "text-gray-400"}>{String(live.showBetaBanner)}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-gray-500">enableNewPricing</span>
              <span className={live.enableNewPricing ? "text-green-600 font-medium" : "text-gray-400"}>{String(live.enableNewPricing)}</span>
            </div>
          </div>
        </div>

        <div className={`rounded-lg border p-3 ${panelBorder}`}>
          <p className={`text-xs font-semibold mb-2 ${panelLabel}`}>{panelTitle}</p>
          <div className="space-y-1 text-xs">
            <div className="flex justify-between">
              <span className={spanColor}>showBetaBanner</span>
              <span className={`font-medium ${bannerValueColor}`}>
                {String(cached.showBetaBanner)}
                {bannerStale && " ⚠ stale"}
              </span>
            </div>
            <div className="flex justify-between">
              <span className={spanColor}>enableNewPricing</span>
              <span className={`font-medium ${pricingValueColor}`}>
                {String(cached.enableNewPricing)}
                {pricingStale && " ⚠ stale"}
              </span>
            </div>
          </div>
        </div>
      </div>

      <div className="flex flex-wrap gap-2">
        <form action={toggleFlag.bind(null, "showBetaBanner")}>
          <button
            type="submit"
            className="rounded border border-gray-300 bg-white px-3 py-1.5 text-xs text-gray-600 hover:bg-gray-100 hover:border-gray-400 hover:text-gray-800 active:scale-95 transition-all cursor-pointer"
          >
            Toggle showBetaBanner (no revalidate)
          </button>
        </form>
        <form action={toggleFlagAndRevalidate.bind(null, "showBetaBanner")}>
          <button
            type="submit"
            className="rounded border border-green-300 bg-green-50 px-3 py-1.5 text-xs text-green-700 hover:bg-green-100 hover:border-green-500 hover:text-green-900 active:scale-95 transition-all cursor-pointer"
          >
            Toggle + updateTag
          </button>
        </form>
        <form action={toggleFlag.bind(null, "enableNewPricing")}>
          <button
            type="submit"
            className="rounded border border-gray-300 bg-white px-3 py-1.5 text-xs text-gray-600 hover:bg-gray-100 hover:border-gray-400 hover:text-gray-800 active:scale-95 transition-all cursor-pointer"
          >
            Toggle enableNewPricing (no revalidate)
          </button>
        </form>
      </div>

      {strategy === "use-cache" && (
        <p className="text-xs text-amber-700 bg-amber-50 border border-amber-100 rounded p-2">
          Under <strong>use cache</strong>: toggle a flag without revalidating, then reload - the cached panel still shows the old value. Use &quot;Toggle + updateTag&quot; to
          force the cache to pick up the new flag.
        </p>
      )}
    </div>
  );
}

// ─── Edge Case 8: Role change - safe vs risky cache pattern ──────────────────
// Shows the difference between checking roles inside vs outside the cache boundary.

// BAD: reads the role from shared server state instead of taking it as an
// argument. The cache key is identical for every role, so the first caller's
// role (and the content gated on it) is served to everyone until the entry is
// cleared or expires - even after that user's own role changes.
async function getBrokenRoleContent() {
  "use cache";
  cacheLife("hours");
  cacheTag("edge-role-broken");
  const role = getCurrentUser()?.orgRole ?? "no org role"; // NOT an argument
  return {
    role,
    content: role === "org:admin" ? "Admin-only content" : "Member content",
  };
}

async function RoleExperiment({ orgRole }: Readonly<{ orgRole: string | null }>) {
  const broken = await getBrokenRoleContent();
  const currentRole = orgRole ?? "no org role";

  return (
    <div className="flex flex-col gap-3">
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <div className="rounded-lg border border-red-200 bg-red-50 p-3">
          <p className="text-xs font-semibold text-red-700 mb-2">Risky - role checked inside cache</p>
          <div className="space-y-1 text-xs">
            <div className="flex justify-between">
              <span className="text-red-400">Cached role</span>
              <span className="text-red-700 font-medium">{broken.role}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-red-400">Your actual role</span>
              <span className="text-red-700 font-medium">{currentRole}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-red-400">Match?</span>
              <span className={`font-medium ${broken.role === currentRole ? "text-green-600" : "text-red-700"}`}>
                {broken.role === currentRole ? "yes" : "no - wrong role served"}
              </span>
            </div>
          </div>
          <p className="text-xs text-red-500 mt-2">Showing: {broken.content}</p>
        </div>

        <div className="rounded-lg border border-green-200 bg-green-50 p-3">
          <p className="text-xs font-semibold text-green-700 mb-2">Safe - role checked outside cache</p>
          <div className="space-y-1 text-xs">
            <div className="flex justify-between">
              <span className="text-green-500">auth() called</span>
              <span className="text-green-700 font-medium">outside cache boundary</span>
            </div>
            <div className="flex justify-between">
              <span className="text-green-500">Your role</span>
              <span className="text-green-700 font-medium">{currentRole}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-green-500">Content shown</span>
              <span className="text-green-700 font-medium">{currentRole === "org:admin" ? "admin content" : "member content"}</span>
            </div>
          </div>
          <p className="text-xs text-green-600 mt-2">Role is resolved per-request via auth() - not baked into cache.</p>
        </div>
      </div>

      <p className="text-xs text-gray-500 bg-gray-50 border border-gray-100 rounded p-2">
        <strong>Safe pattern:</strong> Call <code>auth()</code> outside any cached function. Pass the resolved role as a parameter if the cached content needs to vary by role,
        or keep role-gated logic entirely outside the cache boundary.
      </p>

      <form action={clearBrokenRoleCache}>
        <button
          type="submit"
          className="rounded border border-gray-300 bg-white px-3 py-1.5 text-xs text-gray-600 hover:bg-gray-100 hover:border-gray-400 hover:text-gray-800 active:scale-95 transition-all cursor-pointer"
        >
          Clear risky cache (next visitor&apos;s role gets cached)
        </button>
      </form>
    </div>
  );
}

// ─── Edge Case 9: Sign out and cached pages ───────────────────────────────────
// Shows that middleware (proxy.ts) redirects signed-out users before any cached
// content is served. Proxy is the first check, not the only one: the Next docs
// (authentication.md, "Proxy") say security checks belong close to the data too.

async function SignOutExperiment({ userId }: Readonly<{ userId: string | null }>) {
  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-col gap-1.5">
        <ResultRow label="Current auth state" value={userId ? "signed in" : "signed out"} highlight={userId ? "good" : "neutral"} />
        <ResultRow label="/dashboard access" value="blocked by middleware before cache is checked" highlight="good" />
        <ResultRow label="/admin access" value="blocked by middleware before cache is checked" highlight="good" />
        <ResultRow label="/products and /recommendation access" value="blocked by middleware before cache is checked" highlight="good" />
      </div>

      <div className="rounded-lg border border-gray-100 bg-gray-50 p-3 text-xs text-gray-600 space-y-2">
        <p>
          <strong>How it works:</strong> <code>proxy.ts</code> (Next.js 16 middleware) runs before any page rendering or cache lookup. Clerk validates the session token there,
          in the Node.js runtime (the default for proxy.ts). If the token is missing or expired, the request is redirected to sign-in immediately.
        </p>
        <p>
          <strong>A warm cache does not skip the proxy.</strong> Even if <code>/dashboard</code> has a warm cache entry, a signed-out user never reaches the cached content -
          the middleware intercepts first.
        </p>
        <p>
          <strong>Proxy should not be your only check.</strong> The Next.js docs say Proxy &quot;should not be your only line of defense in protecting your data&quot; and that
          security checks belong as close as possible to the data source. This demo relies on <code>proxy.ts</code> alone, so a route left out of its matcher would have no
          other guard, and the docs warn that server actions are reachable by direct POST requests, not just through the UI. In a real app, also verify the session (and role,
          where it matters) in a data access layer and inside each server action. Do it <em>before</em> calling a <code>use cache</code> function, never inside one, and pass
          the resulting <code>userId</code> in as an argument.
        </p>
        <p>
          <strong>To verify:</strong> Sign out, then manually navigate to <code>/dashboard</code>, <code>/admin</code> or <code>/products</code>. You will be redirected to
          sign-in. The cached product data is still warm on the server, but a signed-out request never reaches it.
        </p>
      </div>
    </div>
  );
}

// ─── Edge Case 10: Cache key explosion / too much cache ──────────────────────
// Demonstrates what happens when you cache per-user per-product -
// the number of unique cache entries grows as N_users * N_products.

const SIMULATED_USERS = 500;
const SIMULATED_PRODUCTS = 50;

async function getCachedUserProduct(userId: string, productId: string) {
  "use cache";
  cacheLife("hours");
  // cacheTag takes several tags. Tagging along both dimensions lets you clear
  // one product for every user, or one user's entries, without a tag per entry.
  cacheTag(`user-product:user-${userId}`, `user-product:product-${productId}`);
  // Simulates a per-user per-product recommendation score or preference
  return { userId, productId, score: Math.random() };
}

async function CacheLimitsExperiment({ userId }: Readonly<{ userId: string | null }>) {
  const uniqueKeys = SIMULATED_USERS * SIMULATED_PRODUCTS;
  // Rough estimate per entry: the serialized return value plus the cache key,
  // tags and bookkeeping each entry carries in server memory.
  const entryBytes = 1024;
  const totalMb = Math.round((uniqueKeys * entryBytes) / (1024 * 1024));

  // Actually cache a few entries to show the pattern is real
  const demoEntries = userId ? await Promise.all(["prod-1", "prod-2", "prod-3"].map((pid) => getCachedUserProduct(userId, pid))) : [];

  return (
    <div className="flex flex-col gap-4">
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <div className="rounded-lg border border-gray-200 bg-gray-50 p-3 text-center">
          <p className="text-2xl font-bold text-gray-800">{SIMULATED_USERS.toLocaleString()}</p>
          <p className="text-xs text-gray-400 mt-0.5">simulated users</p>
        </div>
        <div className="rounded-lg border border-gray-200 bg-gray-50 p-3 text-center">
          <p className="text-2xl font-bold text-gray-800">{SIMULATED_PRODUCTS}</p>
          <p className="text-xs text-gray-400 mt-0.5">products</p>
        </div>
        <div className="rounded-lg border border-red-200 bg-red-50 p-3 text-center">
          <p className="text-2xl font-bold text-red-700">{uniqueKeys.toLocaleString()}</p>
          <p className="text-xs text-red-400 mt-0.5">unique cache keys</p>
        </div>
      </div>

      <div className="rounded-lg border border-amber-200 bg-amber-50 p-3 space-y-2 text-xs text-amber-800">
        <p>
          <strong>Memory estimate:</strong> {uniqueKeys.toLocaleString()} entries x ~1 KB each = ~{totalMb}MB just for this one cached function. That is a rough figure: each
          entry holds the serialized return value plus its cache key, tags and bookkeeping, and bigger return values scale it up fast. Add more user-specific functions and it
          multiplies.
        </p>
        <p>
          <strong>Eviction risk:</strong> Next&apos;s default handler keeps entries in an in-memory LRU capped at 50 MB (<code>cacheMaxMemorySize</code>, counting serialized
          values). Once full, it drops the least recently used entries one at a time to make room. So a key explosion does not grow memory forever: it pushes other entries
          out, including shared ones like product data, and hit rates fall for everyone. Evicted entries are rebuilt one by one, only when someone asks for them again - not
          all at once.
        </p>
        <p>
          <strong>Thundering herd</strong> is a different problem: many requests missing the <em>same</em> key at the same moment, such as a popular shared entry right after
          it expires. Per-user keys rarely cause one, since each key has a single user. Within one server, the default handler also makes a request wait for a fill of the same
          key that is already in progress.
        </p>
        <p>
          <strong>Invalidation:</strong> <code>cacheTag</code> accepts several tags, so tag each entry along both dimensions. This demo tags by user and by product:
          revalidating a product tag clears that product for all {SIMULATED_USERS.toLocaleString()} users, and revalidating a user tag clears that user&apos;s{" "}
          {SIMULATED_PRODUCTS} entries. No per-entry calls or global wipe needed. The catch: a product-wide clear makes {SIMULATED_USERS.toLocaleString()} users miss on their
          next visit.
        </p>
      </div>

      {demoEntries.length > 0 && (
        <div>
          <p className="text-xs text-gray-500 mb-2">Live demo: your actual cache entries (userId x product):</p>
          <div className="flex flex-col gap-1.5">
            {demoEntries.map((e) => (
              <div key={e.productId} className="flex items-center justify-between rounded border border-gray-100 bg-white px-3 py-2 text-xs">
                <span className="font-mono text-gray-400">
                  {e.userId.slice(0, 8)}... x {e.productId}
                </span>
                <span className="text-gray-600">score: {e.score.toFixed(4)}</span>
                <span className="rounded bg-green-50 border border-green-100 px-1.5 py-0.5 text-green-600">cached</span>
              </div>
            ))}
          </div>
          <p className="text-xs text-gray-400 mt-1.5">Reload the page - scores stay frozen (cached). Each user gets their own set of entries.</p>
        </div>
      )}

      <div className="rounded-lg border border-gray-100 bg-gray-50 p-3 text-xs text-gray-600 space-y-1.5">
        <p>
          <strong>Safe alternatives:</strong>
        </p>
        <p>1. Cache only the shared product data globally, compute user-specific scores at request time.</p>
        <p>2. Store user preferences in a database, not the Next.js cache.</p>
        <p>3. If caching per-user is necessary, set very short lifetimes and keep payloads small.</p>
      </div>
    </div>
  );
}

// ─── Edge Case 11: Switch users - verify no data leaks ───────────────────────
// A guided step-by-step test to confirm user-specific data is isolated.

async function SwitchUsersExperiment({ userId, displayName }: Readonly<{ userId: string | null; displayName: string }>) {
  return (
    <div className="flex flex-col gap-4">
      <div className="rounded-lg border border-indigo-200 bg-indigo-50 p-3">
        <p className="text-xs font-semibold text-indigo-700 mb-1">Current session</p>
        <div className="space-y-1 text-xs">
          <div className="flex justify-between">
            <span className="text-indigo-400">Signed in as</span>
            <span className="text-indigo-700 font-medium">{displayName}</span>
          </div>
          <div className="flex justify-between">
            <span className="text-indigo-400">User ID</span>
            <span className="font-mono text-indigo-600 text-xs">{userId?.slice(0, 20)}...</span>
          </div>
        </div>
      </div>

      <div className="space-y-2">
        <p className="text-xs font-semibold text-gray-700">How to run the test:</p>
        <ol className="space-y-2">
          {[
            {
              step: 1,
              label: "Note your user ID prefix above",
              detail: "The first 20 chars are shown. This uniquely identifies your cache boundary.",
              color: "border-gray-200 bg-white",
              num: "bg-gray-100 text-gray-600",
            },
            {
              step: 2,
              label: "Switch this page to the use cache strategy",
              detail:
                "Click the use cache tab above. Edge Case 3's green panel fetches your user profile and caches it under your userId. (Opening /dashboard?strategy=use-cache does the same.)",
              color: "border-gray-200 bg-white",
              num: "bg-gray-100 text-gray-600",
            },
            {
              step: 3,
              label: "Sign out via the top-right menu",
              detail: "Use the Clerk UserButton to sign out. You will be redirected away from this page.",
              color: "border-gray-200 bg-white",
              num: "bg-gray-100 text-gray-600",
            },
            {
              step: 4,
              label: "Sign in as a different user",
              detail: "Use a second test account. If you only have one account, open an incognito window.",
              color: "border-gray-200 bg-white",
              num: "bg-gray-100 text-gray-600",
            },
            {
              step: 5,
              label: "Return here and check the user ID",
              detail: "The user ID prefix should be different. Each user has an isolated cache entry.",
              color: "border-green-100 bg-green-50",
              num: "bg-green-200 text-green-700",
            },
            {
              step: 6,
              label: "Compare Edge Case 3 (Broken panel)",
              detail:
                "The red Broken panel in experiment #3 still shows the first user's data, and 'Is this you?' says no - that is the leak. The green Correct panel shows your own data.",
              color: "border-amber-100 bg-amber-50",
              num: "bg-amber-200 text-amber-700",
            },
          ].map(({ step, label, detail, color, num }) => (
            <div key={step} className={`flex gap-3 rounded-lg border p-3 ${color}`}>
              <div className={`shrink-0 h-5 w-5 rounded-full text-xs font-bold flex items-center justify-center mt-0.5 ${num}`}>{step}</div>
              <div>
                <p className="text-xs font-medium text-gray-700">{label}</p>
                <p className="text-xs text-gray-500 mt-0.5">{detail}</p>
              </div>
            </div>
          ))}
        </ol>
      </div>

      <div className="rounded-lg border border-gray-100 bg-gray-50 p-3 text-xs text-gray-600 space-y-1.5">
        <p>
          <strong>What you are verifying:</strong>
        </p>
        <p>
          Cached functions that include <code>userId</code> as a parameter generate a separate cache entry per user. User A data is never returned to User B. The cache key
          includes the full userId, so even if timing aligns, there is no cross-contamination.
        </p>
        <p>
          The broken pattern (Edge Case 3) shows what happens when <code>userId</code> is not in the cache key - the same entry is returned to everyone.
        </p>
      </div>
    </div>
  );
}

// ─── Page ─────────────────────────────────────────────────────────────────────

async function EdgeCasesContent({ searchParams }: Readonly<{ searchParams: SearchParams }>) {
  const { strategy = "none", category = "" } = await searchParams;
  const { userId, orgRole } = await auth();
  const clerkUser = await currentUser();
  const displayName = clerkUser?.firstName ?? clerkUser?.emailAddresses[0]?.emailAddress ?? "You";

  // ANTI-PATTERN for Edge Cases 3 and 8: publish the user to shared server state.
  // The broken cached functions read it instead of taking it as an argument.
  setCurrentUser(userId ? { userId, displayName, orgRole: orgRole ?? null } : null);
  // Same anti-pattern for Edge Case 2: publish the URL's category filter to shared state.
  setCurrentCategory(category);

  return (
    <div className="flex flex-col gap-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-indigo-600">Edge Cases</h1>
          <p className="text-sm text-indigo-400 mt-1">Deliberate experiments showing what breaks and why. Switch strategies to compare.</p>
        </div>
        <StrategyTabs currentStrategy={strategy} />
      </div>

      <ExperimentCard
        number={1}
        title="Sibling components calling the same function"
        risk="dedup"
        what="Two server components both call getProducts() in the same render."
        learning="react cache() deduplicates within a request - 2 sibling calls = 1 real fetch. no-cache always fetches twice. use cache hits the persistent store, costing 0 fetches after first load."
      >
        <Suspense fallback={<div className="h-16 animate-pulse bg-gray-100 rounded" />}>
          <DedupExperiment strategy={strategy} />
        </Suspense>
      </ExperimentCard>

      <ExperimentCard
        number={2}
        title="Search param missing from the cache key"
        risk="staleness"
        what="The category filter in the URL changes, but the broken cached function reads it from shared server state instead of taking it as an argument - so the first category requested is returned for every URL."
        learning="Cache keys come from a cached function's arguments (and any local variables it captures). Pass the search param in as an argument and each value gets its own cache entry. A value read any other way is not in the key, so the first request's filter is served for every URL. Every distinct value is a new entry, so unbounded params grow the cache (see Edge Case 10)."
      >
        <Suspense fallback={<div className="h-16 animate-pulse bg-gray-100 rounded" />}>
          <SearchParamsExperiment strategy={strategy} category={category} />
        </Suspense>
      </ExperimentCard>

      <ExperimentCard
        number={3}
        title="User-specific data cached without a user boundary"
        risk="data-leak"
        what="A cached function reads the current user from shared server state instead of receiving userId as an argument - the first visitor's data is cached and returned to all users."
        learning="Never cache user-specific data without including userId in the function signature. Without it, the first user's data is permanently cached and served to everyone."
      >
        <Suspense fallback={<div className="h-16 animate-pulse bg-gray-100 rounded" />}>
          {userId ? (
            <UserLeakExperiment userId={userId} displayName={displayName} strategy={strategy} />
          ) : (
            <p className="text-sm text-gray-400">Sign in to see this experiment.</p>
          )}
        </Suspense>
      </ExperimentCard>

      <ExperimentCard
        number={4}
        title="cookies() called inside a use cache function"
        risk="runtime-error"
        what="Reading cookies() is a dynamic operation. use cache creates a static context - the two are incompatible."
        learning="cookies(), headers(), and any request-specific API will throw when called inside a use cache function. Read them outside and pass the value as a parameter."
      >
        <Suspense fallback={<div className="h-16 animate-pulse bg-gray-100 rounded" />}>
          <CookiesInCacheExperiment />
        </Suspense>
      </ExperimentCard>

      <ExperimentCard
        number={5}
        title="headers() called inside a use cache function"
        risk="runtime-error"
        what="Same incompatibility as cookies() - headers are per-request, cache is cross-request."
        learning="The cache context is deliberately isolated from the request. This is a feature - it prevents accidentally baking request-specific values into the cache."
      >
        <Suspense fallback={<div className="h-16 animate-pulse bg-gray-100 rounded" />}>
          <HeadersInCacheExperiment />
        </Suspense>
      </ExperimentCard>

      <ExperimentCard
        number={6}
        title="Live price and inventory staleness"
        risk="staleness"
        what="Volatile data (price drifts ±3% every 10s) compared against what the cache is actually serving."
        learning="Under use cache with the 'hours' profile, live values can be up to an hour out of date, while the real price changes every ~10s. The longer the cache lifetime, the larger the potential staleness gap. Go to Admin and mutate without revalidating to force the worst case."
      >
        <Suspense fallback={<div className="h-24 animate-pulse bg-gray-100 rounded" />}>
          <StalenessExperiment strategy={strategy} />
        </Suspense>
      </ExperimentCard>

      <ExperimentCard
        number={7}
        title="Feature flags baked into cache at first render"
        risk="staleness"
        what="A cached function reads feature flags at cache time. Changing a flag afterward has no effect until the cache is invalidated."
        learning="Environment variables and in-memory flags read inside 'use cache' are frozen at the time the cache entry is created. Always invalidate the tag (updateTag in a server action) when a flag changes, or read flags outside the cache boundary."
      >
        <Suspense fallback={<div className="h-24 animate-pulse bg-gray-100 rounded" />}>
          <FeatureFlagsExperiment strategy={strategy} />
        </Suspense>
      </ExperimentCard>

      <ExperimentCard
        number={8}
        title="Role change - safe vs risky cache pattern"
        risk="data-leak"
        what="Cached content that includes role-gated logic without the role in the cache key serves the wrong content to users with different roles."
        learning="auth() must be called outside any cached function. If cached content varies by role, pass the role as a parameter so it becomes part of the cache key."
      >
        <Suspense fallback={<div className="h-24 animate-pulse bg-gray-100 rounded" />}>
          <RoleExperiment orgRole={orgRole ?? null} />
        </Suspense>
      </ExperimentCard>

      <ExperimentCard
        number={9}
        title="Sign out and revisit cached pages"
        risk="data-leak"
        what="Verifies that middleware redirects signed-out users before the cache layer is reached, so a warm cache does not skip the proxy."
        learning="proxy.ts (Next.js 16 middleware) runs on the server, in the Node.js runtime by default, before any rendering or cache lookup, so a signed-out user is redirected before receiving cached content. But Proxy is the first line of defense, not the only one: per the Next.js docs, also check auth close to the data (a data access layer and each server action), outside any use cache function."
      >
        <Suspense fallback={<div className="h-24 animate-pulse bg-gray-100 rounded" />}>
          <SignOutExperiment userId={userId} />
        </Suspense>
      </ExperimentCard>

      <ExperimentCard
        number={10}
        title="Cache key explosion - too much cache"
        risk="staleness"
        what="Caching per-user per-product creates N_users x N_products unique cache entries. At scale they fill the cache and push out other entries, including shared ones, and clearing them needs tags along both dimensions."
        learning="Cache size grows multiplicatively when you add user dimensions to cache keys. Only cache what is genuinely shared or stable. User-specific computed values usually belong in a database, not the Next.js cache."
      >
        <Suspense fallback={<div className="h-24 animate-pulse bg-gray-100 rounded" />}>
          <CacheLimitsExperiment userId={userId} />
        </Suspense>
      </ExperimentCard>

      <ExperimentCard
        number={11}
        title="Switch users - verify no data leaks across accounts"
        risk="data-leak"
        what="A guided step-by-step test confirming that user-specific cached data is isolated per userId and never leaked to a different account."
        learning="Including userId as a parameter to cached functions creates a separate cache entry per user. Without it (Edge Case 3), the first user's data is returned to everyone. This test walks you through proving the boundary holds."
      >
        <Suspense fallback={<div className="h-24 animate-pulse bg-gray-100 rounded" />}>
          <SwitchUsersExperiment userId={userId} displayName={displayName} />
        </Suspense>
      </ExperimentCard>
    </div>
  );
}

export default function EdgeCasesPage({ searchParams }: Readonly<{ searchParams: SearchParams }>) {
  return (
    <Suspense fallback={<div className="h-64 animate-pulse rounded-xl bg-gray-100" />}>
      <EdgeCasesContent searchParams={searchParams} />
    </Suspense>
  );
}
