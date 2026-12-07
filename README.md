# CacheLab

A Next.js 16 project that compares three caching strategies side by side and makes abstract caching behavior visible and testable. Some knowledge of caching is required.

## Caching basics

Caching means keeping the result of slow work, such as a database query or an API call, so the next time you need it you can reuse it instead of doing the work again. Pages get faster and your backend does less work. The cost is freshness: a cached result is a copy, so if the real data changes, the copy is out of date ("stale") until it is refreshed or thrown away.

How to use caching comes down to three questions:

- **What is the key?** The inputs that decide which cached copy you get. If two users or two filters produce the same key, they get the same copy.
- **How long does it live?** How long a copy can be reused before it is refreshed.
- **How is it cleared?** What removes a copy early when the underlying data changes.

### The three approaches in this project

**1. No cache.** Every call goes straight to the data source. Always fresh, always correct, and always slow. This is the baseline the other two are compared against.

**2. React `cache()`.** Remembers a function's result for the length of **one request**. If several components on the same page call the same function with the same arguments, the work happens once and the rest reuse it. When the request finishes, everything is forgotten, so the next page load starts fresh. Low risk, but it never speeds up a repeat visit.

**3. Next.js `"use cache"`.** Stores a function's result on the server and reuses it **across requests and across users** until it expires or is cleared. This is where the big speed-ups come from, and also where the risks are:

- The key is built from the function's **arguments**. Anything the function reads some other way (shared state, a module variable) is not part of the key, which is how one user's data can be served to another.
- `cacheLife(...)` sets how long an entry lives. `cacheTag(...)` labels it so it can be cleared later with `updateTag(...)` (immediately, from a server action) or `revalidateTag(...)` (marked stale, refreshed in the background).
- Entries live in the server's memory. The demos assume one long-running server, such as `npm start` on your machine.

## What it tests

| Strategy        | Mechanism                                           | Scope          | When data refreshes                      |
| --------------- | --------------------------------------------------- | -------------- | ---------------------------------------- |
| No Cache        | Direct fetch on every render                        | Per request    | Every render                             |
| `React cache()` | Request-level memoization                           | Single request | Every new request                        |
| `use cache`     | Server cache of data function return values, tagged | Cross-request  | On `updateTag`/`revalidateTag` or expiry |

## Tech stack

- **Next.js 16** with Partial Pre-Rendering (PPR), `cacheComponents: true`, the `"use cache"` directive, and `cacheLife()` / `cacheTag()` from `next/cache`
- **React 19** with `cache()` from `react` for request-level memoization
- **Clerk v7** for auth, organizations, and role-based content
- **Tailwind CSS v4**
- **TypeScript**

## Setup

### 1. Install dependencies

```bash
npm install
```

### 2. Get your Clerk keys

CacheLab uses [Clerk](https://clerk.com) for sign-in. You need your own free Clerk app and its two API keys.

1. Go to [dashboard.clerk.com](https://dashboard.clerk.com) and sign up. The free plan is enough.
2. Click **Create application**. Name it (for example `CacheLab`), pick at least one sign-in option (**Email** is enough; Google is optional), and click **Create application**.
3. Clerk opens a quickstart. If it asks for a framework, choose **Next.js**. The keys are shown on that page.
4. To find the keys again later: open your application in the Clerk Dashboard and go to the **API keys** page (under **Configure** in the sidebar).
5. Copy both keys:
   - **Publishable key**: starts with `pk_test_`
   - **Secret key**: starts with `sk_test_` (click to reveal it first)

`test` keys belong to Clerk's development instance, which is what you want for running CacheLab locally.

### 3. Configure environment variables

Create a file called `.env.local` in the project root (next to `package.json`) and paste in your keys, plus Clerk's page settings:

```env
NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY=pk_test_...
CLERK_SECRET_KEY=sk_test_...

# Clerk redirect URLs
NEXT_PUBLIC_CLERK_SIGN_IN_URL=/sign-in
NEXT_PUBLIC_CLERK_SIGN_UP_URL=/sign-up
NEXT_PUBLIC_CLERK_AFTER_SIGN_IN_URL=/dashboard
NEXT_PUBLIC_CLERK_AFTER_SIGN_UP_URL=/dashboard
```

- Keep the **secret key** private. `.env.local` is already git-ignored, so it won't be committed. Don't paste the key anywhere else. If it leaks, roll a new one on the **API keys** page.
- Restart the server after changing `.env.local`; it is only read at startup.

### 4. Enable Clerk Organizations (optional)

Only needed for the org and role parts of the Dashboard and Edge Case 8. In your Clerk dashboard, go to **Organizations** and enable the feature. Create at least one organization and add your test account as a member. Assign yourself the `org:admin` role to see the admin-only content on the Dashboard page.

### 5. Run the dev server

```bash
npm run dev
```

Open [http://localhost:3000](http://localhost:3000).

- **Sign-in doesn't survive a restart.** Every time the server starts (dev or production), anyone signed in during an earlier run is signed out and sent to the sign-in page. `proxy.ts` handles this.
- **The Turbopack dev cache is cleared when the dev server stops** (including after a crash), so each `npm run dev` starts clean. A stale cache can make the dev server crash with "JavaScript heap out of memory". To keep the cache for faster restarts, use `npm run dev:keep-cache`.

### 6. Build for production

Test caching behavior against the production build:

```bash
npm run build && npm start
```

`"use cache"` does work in dev mode, but editing a file clears its cache entries and dev rendering does extra work, so timings and hit counts differ from production.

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
│   │       ├── page.tsx              # Eleven caching edge case experiments
│   │       └── actions.ts            # Feature flag toggles and clear-cache server actions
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
│   ├── db.ts                         # In-memory products, live prices, profiles, admin stats
│   ├── current-user.ts               # Deliberate anti-pattern: shared "current user" (Edge Cases 3, 8)
│   ├── current-filter.ts             # Deliberate anti-pattern: shared category filter (Edge Case 2)
│   ├── fetch-counter.ts              # In-memory hit/miss counters and per-product logs
│   ├── feature-flags.ts              # In-memory feature flags for Edge Case 7
│   └── strategies/
│       ├── no-cache.ts               # Direct fetch wrappers
│       ├── react-cache.ts            # React cache() memoized wrappers
│       └── use-cache.ts              # "use cache" cached function wrappers
├── proxy.ts                          # Auth middleware (Next.js 16 renamed middleware.ts); signs out on restart
├── scripts/
│   └── dev.mjs                       # npm run dev: runs next dev, clears the Turbopack cache on stop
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
| `/edge-cases`     | Yes           | Eleven experiments showing caching failure modes  |

---

## Data layer

All data functions in `lib/data.ts` simulate a real database with artificial delays:

| Function                                | Delay | Represents                     |
| --------------------------------------- | ----- | ------------------------------ |
| `fetchProducts()`                       | 800ms | Product catalog query          |
| `fetchProductById(id)`                  | 600ms | Single product lookup          |
| `fetchLiveData(id)`                     | 200ms | Live inventory or pricing feed |
| `fetchUserProfile(userId, displayName)` | 400ms | User record fetch              |
| `fetchAdminStats()`                     | 500ms | Aggregated analytics query     |

Every call to these functions also increments the fetch counter in `lib/fetch-counter.ts`. This is how the metrics panel distinguishes cache hits (call happened, no fetch) from misses (call triggered a fetch).

---

## Key experiments

### Products page: strategy comparison

Switch between No Cache, React cache(), and use cache using the tabs at the top. Watch the page's Metrics Panel to see calls vs fetches. Under No Cache every call fetches. Under React cache() a second call to the same function with the same arguments in the same request is a free hit, but nothing carries over to the next request. Under use cache the first request fetches and all subsequent requests hit the cache until it expires.

### Cache History Modal

Each product card has a **View history (n)** link under its calls / fetched / hit rate stats, where _n_ is the total number of calls. It opens a modal for that product's **live data calls only** (`getLiveData`: price and inventory). Calls for the product list itself are not included. The modal shows total calls, fetches and hits, a chart of the cumulative hit rate over the last 100 calls (green dots are hits, red dots are misses), and a table of the 20 most recent calls. The Metrics Panel's **Reset counters** button, or a server restart, clears the history.

### Edge Cases

Eleven experiments covering caching failure modes:

1. **Sibling deduplication** -- two components call the same function in one render
2. **Search param missing from the cache key** -- a category filter read from shared state instead of passed in
3. **User data without a user boundary** -- the first visitor's profile is cached and served to everyone
4. **`cookies()` inside `use cache`** -- throws; read it outside and pass the value in
5. **`headers()` inside `use cache`** -- same as above
6. **Live price and inventory staleness** -- cached values lag the real data by up to an hour
7. **Feature flags baked in** -- flags captured at cache time, not toggle time
8. **Role change** -- the first caller's org role is cached without the role in the cache key
9. **Sign out and revisit cached pages** -- `proxy.ts` blocks signed-out requests before any cache lookup
10. **Cache key explosion** -- per-user, per-product keys grow as users x products
11. **Switch users** -- a guided test that per-user cache entries stay isolated

### Recommendation matrix

`/recommendation` shows a decision table: given your data's freshness requirements, user specificity, and request volume, which strategy fits best. Also includes hard rules (never cache tokens, always scope to user, etc.).

---

## Metrics panel

Shown on `/products`, the product detail page, `/dashboard` and `/admin`. Shows:

- **Total calls** across all strategy functions
- **Fetches (misses)** -- how many times the data layer was actually reached
- **Cache hits** -- calls served from cache (calls minus fetches)
- **Per-function breakdown** with hit rate percentage
- **Reset counters** button -- zeroes all counters and per-product logs and re-renders the page. Cached data is kept; restart the server for a cold cache.

---

## Auth and protected routes

`proxy.ts` (Next.js 16's renamed `middleware.ts`) uses Clerk's `clerkMiddleware` to protect `/products`, `/recommendation`, `/dashboard`, `/admin`, and `/edge-cases`. Unauthenticated requests to these routes are redirected to sign in.

This demo relies on `proxy.ts` alone. In a real app, Proxy should not be the only check: the Next.js docs say it "should not be your only line of defense in protecting your data" and that security checks belong as close as possible to the data source. Server actions are also reachable by direct POST requests, not just through the UI. Also verify the session (and role, where it matters) in a data access layer and inside each server action, before calling any `"use cache"` function.

The Dashboard page reads `orgRole` and `orgId` from `auth()`. It shows org info only when an organization is active, and different content for `org:admin` vs regular members.

---

## Key rules this project validates

- `React cache()` deduplicates within a single request only. A second page load fetches fresh.
- `"use cache"` persists across requests but bakes in all values at cache time, including feature flags, user roles, and auth tokens.
- With Next's default in-memory cache handler, a `"use cache"` entry is dropped once it is older than its `cacheLife` **revalidate** time, not its expire time. `"seconds"` keeps an entry for about 1s, `"minutes"` for about 60s and `"hours"` for about 1h.
- `revalidateTag(tag, profile)` takes two arguments in Next.js 16; the one-argument form is deprecated. It marks data stale, so the next visit can still get the old value once. In server actions, `updateTag(tag)` expires it immediately so the user sees their change on the next request.
- PPR and `"use cache"` require `cacheComponents: true` in `next.config.ts`.
- Protected server components must use the async page + Suspense child pattern when `cacheComponents` is enabled.
- Counters are in-memory and reset on server restart. In a real app use Redis or a persistent store.
