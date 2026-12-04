# CacheLab

A Next.js 16 project that compares three caching strategies side by side and makes abstract caching behavior visible and testable.

## What it tests

| Strategy        | Mechanism                     | Scope          | When data refreshes          |
| --------------- | ----------------------------- | -------------- | ---------------------------- |
| No Cache        | Direct fetch on every render  | Per request    | Every render                 |
| `React cache()` | Request-level memoization     | Single request | Every new request            |
| `use cache`     | Full response cache with tags | Cross-request  | On `revalidateTag` or expiry |

## Tech stack

- **Next.js 16** with Partial Pre-Rendering (PPR) and `cacheComponents: true`
- **React 19** with `"use cache"` directive, `cacheLife()`, and `cacheTag()`
- **Clerk v7** for auth, organizations, and role-based content
- **Tailwind CSS v4**
- **TypeScript**

## Setup

### 1. Install dependencies

```bash
npm install
```

### 2. Configure environment variables

Create `.env.local` in the project root:

```env
NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY=pk_test_...
CLERK_SECRET_KEY=sk_test_...
```

Get these from the Clerk dashboard.

### 3. Enable Clerk Organizations

In your Clerk dashboard, go to **Organizations** and enable the feature. Create at least one organization and add your test account as a member. Assign yourself the `org:admin` role to see the admin-only content on the Dashboard page.

### 4. Run the dev server

```bash
npm run dev
```

Open [http://localhost:3000](http://localhost:3000).

### 5. Build for production

PPR and `"use cache"` only behave as documented in production mode:

```bash
npm run build && npm start
```

Always test caching behavior against the production build. Dev mode disables most caching.

---

## Project structure

```
cachelab/
├── app/
│   ├── page.tsx                      # Home page
│   ├── (protected)/
│   │   ├── products/page.tsx         # Products with strategy switcher
│   │   ├── recommendation/page.tsx   # Strategy recommendation matrix
│   │   ├── dashboard/page.tsx        # Auth-gated, role-based content
│   │   ├── admin/page.tsx            # Admin stats, metrics panel
│   │   └── edge-cases/
│   │       ├── page.tsx              # Nine caching edge case experiments
│   │       └── actions.ts            # Feature flag toggle server actions
│   ├── actions.ts                    # Shared reset counters server action
│   └── globals.css
├── components/
│   ├── metrics/
│   │   ├── MetricsPanel.tsx          # Calls / fetches / hit rate display
│   │   └── RenderedAt.tsx            # Client timestamp with hydration suppression
│   ├── products/
│   │   ├── ProductCard.tsx           # Per-product stats and modal trigger
│   │   └── CacheHistoryModal.tsx     # SVG hit rate chart and call log table
│   └── ui/
│       ├── Navbar.tsx                # Navigation with OrganizationSwitcher
│       └── StrategyTabs.tsx          # Tab switcher for caching strategy
├── lib/
│   ├── data.ts                       # Simulated data layer with artificial delays
│   ├── fetch-counter.ts              # In-memory hit/miss counters and per-product logs
│   ├── feature-flags.ts              # In-memory feature flags for Edge Case 7
│   └── strategies/
│       ├── no-cache.ts               # Direct fetch wrappers
│       ├── react-cache.ts            # React cache() memoized wrappers
│       └── use-cache.ts              # "use cache" cached function wrappers
├── proxy.ts                          # Auth middleware (Next.js 16 renamed middleware.ts)
└── README.md
```

---

## Pages

| Route             | Auth required | Purpose                                           |
| ----------------- | ------------- | ------------------------------------------------- |
| `/`               | No            | Overview and nav links                            |
| `/products`       | Yes           | Compare strategies on product and live data cards |
| `/recommendation` | Yes           | When to use each strategy matrix                  |
| `/dashboard`      | Yes           | Role-based org content, strategy comparison       |
| `/admin`          | Yes           | Admin stats, full metrics panel                   |
| `/edge-cases`     | Yes           | Nine experiments showing caching failure modes    |

---

## Data layer

All data functions in `lib/data.ts` simulate a real database with artificial delays:

| Function                 | Delay | Represents                     |
| ------------------------ | ----- | ------------------------------ |
| `getProducts()`          | 300ms | Product catalog query          |
| `getProductById(id)`     | 150ms | Single product lookup          |
| `getLiveData(id)`        | 200ms | Live inventory or pricing feed |
| `getUserProfile(userId)` | 250ms | User record fetch              |
| `getAdminStats()`        | 400ms | Aggregated analytics query     |

Every call to these functions also increments the fetch counter in `lib/fetch-counter.ts`. This is how the metrics panel distinguishes cache hits (call happened, no fetch) from misses (call triggered a fetch).

---

## Key experiments

### Products page: strategy comparison

Switch between No Cache, React cache(), and use cache using the tabs at the top. Watch the Metrics Panel in `/admin` to see calls vs fetches. Under No Cache every render fetches. Under React cache() a second component calling the same function in the same request gets a free hit. Under use cache the first request fetches and all subsequent requests hit the cache until it expires.

### Cache History Modal

Click the chart icon on any product card to open a modal showing the cumulative hit rate over that product's call history. Green dots are hits, red dots are misses. The line shows cumulative hit rate over time.

### Edge Cases

Nine experiments covering caching failure modes:

1. **Stale user profile** -- cached user data that does not update when the record changes
2. **Race condition** -- concurrent requests before cache is warm
3. **Thundering herd** -- cache expiry under high concurrency
4. **Auth token in cache** -- user-specific data incorrectly shared across users
5. **Revalidation gap** -- window between invalidation and repopulation
6. **Memory pressure** -- what happens when the cache fills up
7. **Feature flags baked in** -- flags captured at cache time, not toggle time
8. **Role change** -- org role cached without the role in the cache key
9. **Sign out with cached data** -- stale session data after sign out

### Recommendation matrix

`/recommendation` shows a decision table: given your data's freshness requirements, user specificity, and request volume, which strategy fits best. Also includes hard rules (never cache tokens, always scope to user, etc.).

---

## Metrics panel

Found at `/admin`. Shows:

- **Total calls** across all strategy functions
- **Fetches (misses)** -- how many times the data layer was actually reached
- **Cache hits** -- calls served from cache (calls minus fetches)
- **Per-function breakdown** with hit rate percentage
- **Reset counters** button -- clears all counters and per-product logs immediately without a page reload

---

## Auth and protected routes

`proxy.ts` (Next.js 16's renamed `middleware.ts`) uses Clerk's `clerkMiddleware` to protect `/products`, `/recommendation`, `/dashboard`, `/admin`, and `/edge-cases`. Unauthenticated requests to these routes are redirected to sign in.

The Dashboard page reads `orgRole` from `auth()` and shows different content for `org:admin` vs regular members. The Admin page reads `orgId` and only shows org info when the user belongs to an organization.

---

## Key rules this project validates

- `React cache()` deduplicates within a single request only. A second page load fetches fresh.
- `"use cache"` persists across requests but bakes in all values at cache time, including feature flags, user roles, and auth tokens.
- With Next's default in-memory cache handler, a `"use cache"` entry is dropped once it is older than its `cacheLife` **revalidate** time, not its expire time. `"seconds"` keeps an entry for about 1s, `"minutes"` for about 60s and `"hours"` for about 1h.
- `revalidateTag(tag, profile)` takes two arguments in Next.js 16. The one-argument form is removed.
- PPR and `"use cache"` require `cacheComponents: true` in `next.config.ts`.
- Protected server components must use the async page + Suspense child pattern when `cacheComponents` is enabled.
- Counters are in-memory and reset on server restart. In a real app use Redis or a persistent store.
