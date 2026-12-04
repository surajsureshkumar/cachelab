// Recommendation matrix - the final standup slide.
// Summarises findings across all three caching strategies.

type MatrixRow = {
  criteria: string;
  noCache: { value: string; tone: "good" | "warn" | "bad" | "neutral" };
  reactCache: { value: string; tone: "good" | "warn" | "bad" | "neutral" };
  useCache: { value: string; tone: "good" | "warn" | "bad" | "neutral" };
};

const MATRIX: MatrixRow[] = [
  {
    criteria: "Repeat request performance",
    noCache: { value: "Low - full fetch every time", tone: "bad" },
    reactCache: { value: "Low - same as No Cache (only dedupes within one request)", tone: "bad" },
    useCache: { value: "High - served from cache", tone: "good" },
  },
  {
    criteria: "Data freshness",
    noCache: { value: "Always fresh", tone: "good" },
    reactCache: { value: "Fresh per request", tone: "good" },
    useCache: { value: "Depends on cacheLife profile", tone: "warn" },
  },
  {
    criteria: "Risk of stale data",
    noCache: { value: "None", tone: "good" },
    reactCache: { value: "Low - resets each request", tone: "good" },
    useCache: { value: "High if revalidation is missed", tone: "bad" },
  },
  {
    criteria: "Setup complexity",
    noCache: { value: "Low - zero config", tone: "good" },
    reactCache: { value: "Medium - wrap each function", tone: "warn" },
    useCache: { value: "Medium/High - explicit lifecycle", tone: "warn" },
  },
  {
    criteria: "Debuggability",
    noCache: { value: "High - predictable", tone: "good" },
    reactCache: { value: "Medium - lifetime surprises", tone: "warn" },
    useCache: { value: "Medium - stale state is invisible", tone: "warn" },
  },
  {
    criteria: "Best for user-specific data",
    noCache: { value: "Yes - always safe", tone: "good" },
    reactCache: { value: "Yes - scoped to request", tone: "good" },
    useCache: { value: "Risky without per-user key", tone: "bad" },
  },
  {
    criteria: "Best for stable shared data",
    noCache: { value: "No - wasteful", tone: "bad" },
    reactCache: { value: "Limited - no cross-request gain", tone: "warn" },
    useCache: { value: "Yes - ideal use case", tone: "good" },
  },
  {
    criteria: "Works with auth() / cookies()",
    noCache: { value: "Yes", tone: "good" },
    reactCache: { value: "Yes", tone: "good" },
    useCache: { value: "Not inside it (throws) - read outside, pass values in as arguments", tone: "warn" },
  },
  {
    criteria: "Invalidation control",
    noCache: { value: "N/A - always fresh", tone: "neutral" },
    reactCache: { value: "N/A - request-scoped", tone: "neutral" },
    useCache: { value: "Explicit via updateTag (server actions) or revalidateTag", tone: "warn" },
  },
  {
    criteria: "Migration risk from old Next.js",
    noCache: { value: "Low", tone: "good" },
    reactCache: { value: "Low", tone: "good" },
    useCache: { value: "High - replaces revalidate/dynamic", tone: "bad" },
  },
];

const TONE_CLASSES: Record<string, string> = {
  good: "text-green-700 bg-green-50",
  warn: "text-amber-700 bg-amber-50",
  bad: "text-red-700 bg-red-50",
  neutral: "text-gray-600 bg-gray-50",
};

type RuleCard = { title: string; body: string };

const RULES: RuleCard[] = [
  {
    title: "Never cache auth/session data without a user boundary",
    body: "If you use `use cache` on a function that reads user-specific state, the cache key must include userId (or orgId). Omitting it leaks data between users.",
  },
  {
    title: "Prefer React cache() for sibling deduplication",
    body: "When multiple server components on the same page call the same data function, wrap it with cache(). It's low risk: scoped to one request and reset automatically. Two catches: it only dedupes calls with identical arguments (objects match by identity, not contents, so pass IDs or other primitives), and if the same request changes the data and then reads it again, it returns the old remembered value.",
  },
  {
    title: "Use cache only when lifetime and invalidation are documented",
    body: "Before marking a function with `use cache`, declare: what is cached, cacheLife profile, the revalidation trigger, freshness risk, and the team owner.",
  },
  {
    title: "Keep auth() and currentUser() outside cache boundaries",
    body: "These read request headers - calling them inside a `use cache` function will throw or return wrong data. Always resolve auth before entering the cache layer.",
  },
  {
    title: "Test stale data deliberately",
    body: "Use the Admin page's 'Set price - no revalidate' button to prove your cache serves stale data. If you can't demo it breaking, you haven't tested the invalidation path.",
  },
];

function ToneCell({ value, tone }: Readonly<{ value: string; tone: string }>) {
  return <td className={`px-4 py-3 text-sm ${TONE_CLASSES[tone] ?? TONE_CLASSES.neutral}`}>{value}</td>;
}

export default function RecommendationPage() {
  return (
    <div className="flex flex-col gap-8">
      <div>
        <h1 className="text-2xl font-bold text-indigo-600">Recommendation Matrix</h1>
        <p className="text-sm text-indigo-400 mt-1">Findings from the CacheLab project - which strategy to use and when.</p>
      </div>

      {/* Strategy summary cards */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <div className="rounded-xl border border-red-200 bg-red-50 p-5">
          <p className="text-xs font-semibold uppercase tracking-wide text-red-500 mb-1">No Cache</p>
          <p className="font-bold text-gray-800 mb-2">Use when correctness &gt; speed</p>
          <p className="text-sm text-gray-600">
            Highly dynamic, user-specific, or security-sensitive data. Auth flows, checkout, real-time inventory. Zero config, zero risk of stale data.
          </p>
        </div>
        <div className="rounded-xl border border-blue-200 bg-blue-50 p-5">
          <p className="text-xs font-semibold uppercase tracking-wide text-blue-500 mb-1">React cache()</p>
          <p className="font-bold text-gray-800 mb-2">Use to dedup within a render</p>
          <p className="text-sm text-gray-600">
            Shared data functions called by multiple sibling server components on the same page. Eliminates redundant fetches with no cross-request risk.
          </p>
        </div>
        <div className="rounded-xl border border-green-200 bg-green-50 p-5">
          <p className="text-xs font-semibold uppercase tracking-wide text-green-500 mb-1">use cache</p>
          <p className="font-bold text-gray-800 mb-2">Use for stable shared data</p>
          <p className="text-sm text-gray-600">
            Product catalogs, CMS content, config that rarely changes. Requires explicit cacheLife + cacheTag + updateTag/revalidateTag discipline. Document before you ship.
          </p>
        </div>
      </div>

      {/* Matrix table */}
      <div>
        <h2 className="text-sm font-semibold text-gray-500 uppercase tracking-wide mb-3">Results Table</h2>
        <div className="overflow-x-auto rounded-xl border border-gray-200">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-gray-50 border-b border-gray-200">
                <th className="px-4 py-3 text-xs font-semibold text-gray-500 uppercase tracking-wide w-48">Criteria</th>
                <th className="px-4 py-3 text-xs font-semibold text-red-500 uppercase tracking-wide">No Cache</th>
                <th className="px-4 py-3 text-xs font-semibold text-blue-500 uppercase tracking-wide">React cache()</th>
                <th className="px-4 py-3 text-xs font-semibold text-green-600 uppercase tracking-wide">use cache</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {MATRIX.map((row) => (
                <tr key={row.criteria}>
                  <td className="px-4 py-3 text-sm font-medium text-gray-700">{row.criteria}</td>
                  <ToneCell value={row.noCache.value} tone={row.noCache.tone} />
                  <ToneCell value={row.reactCache.value} tone={row.reactCache.tone} />
                  <ToneCell value={row.useCache.value} tone={row.useCache.tone} />
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Recommended team rules */}
      <div>
        <h2 className="text-sm font-semibold text-gray-500 uppercase tracking-wide mb-3">Recommended Team Rules</h2>
        <div className="flex flex-col gap-3">
          {RULES.map((rule) => (
            <div key={rule.title} className="rounded-xl border border-gray-200 bg-white p-4">
              <p className="font-medium text-gray-800 mb-1">{rule.title}</p>
              <p className="text-sm text-gray-500">{rule.body}</p>
            </div>
          ))}
        </div>
      </div>

      {/* What broke */}
      <div className="rounded-xl border border-amber-200 bg-amber-50 p-5">
        <h2 className="font-semibold text-amber-800 mb-3">What broke or became risky</h2>
        <ul className="space-y-1.5 text-sm text-amber-800 list-disc list-inside">
          <li>User-specific content cached without a user boundary - demonstrated in Edge Cases.</li>
          <li>Mutations need explicit updateTag (or revalidateTag) calls - a missed invalidation means stale UI until the cache entry expires.</li>
          <li>Developers can confuse request-level cache (React cache) with persistent cache (use cache).</li>
          <li>
            Existing <code className="font-mono text-xs bg-amber-100 px-1 rounded">revalidate</code>,{" "}
            <code className="font-mono text-xs bg-amber-100 px-1 rounded">dynamic</code>, and <code className="font-mono text-xs bg-amber-100 px-1 rounded">fetchCache</code>{" "}
            route configs are replaced by use cache primitives.
          </li>
          <li>
            Calling <code className="font-mono text-xs bg-amber-100 px-1 rounded">cookies()</code> or{" "}
            <code className="font-mono text-xs bg-amber-100 px-1 rounded">headers()</code> inside a use cache function throws at runtime.
          </li>
        </ul>
      </div>
    </div>
  );
}
