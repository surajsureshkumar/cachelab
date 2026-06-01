import { Suspense } from "react";
import { auth, currentUser } from "@clerk/nextjs/server";
import { MetricsPanel } from "@/components/metrics/MetricsPanel";
import { StrategyTabs } from "@/components/ui/StrategyTabs";

import * as NoCache from "@/lib/strategies/no-cache";
import * as ReactCache from "@/lib/strategies/react-cache";
import * as UseCache from "@/lib/strategies/use-cache";

type SearchParams = Promise<{ strategy?: string }>;

function planColor(plan: string) {
  if (plan === "enterprise") return "text-purple-600";
  if (plan === "pro") return "text-blue-600";
  return "text-gray-600";
}

async function fetchWithTiming(strategy: string, userId: string, displayName: string) {
  const start = Date.now();
  let profile;
  if (strategy === "react-cache") {
    profile = await ReactCache.getUserProfile(userId, displayName);
  } else if (strategy === "use-cache") {
    profile = await UseCache.getUserProfile(userId, displayName);
  } else {
    profile = await NoCache.getUserProfile(userId, displayName);
  }
  return { profile, renderMs: Date.now() - start };
}

// All dynamic access (auth, currentUser, data fetching) lives here - inside Suspense.
async function DashboardContent({
  searchParams,
}: Readonly<{ searchParams: SearchParams }>) {
  const { strategy = "none" } = await searchParams;
  const { userId, orgRole, orgId } = await auth();
  const clerkUser = await currentUser();

  if (!userId || !clerkUser) return null;

  const displayName =
    clerkUser.firstName ?? clerkUser.emailAddresses[0]?.emailAddress ?? "User";
  const { profile, renderMs } = await fetchWithTiming(strategy, userId, displayName);

  return (
    <div className="flex flex-col gap-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-indigo-600">Dashboard</h1>
          <p className="text-sm text-indigo-400 mt-1">
            User-specific data - the key place where caching can leak data between users.
          </p>
        </div>
        <StrategyTabs currentStrategy={strategy} />
      </div>

      <MetricsPanel strategy={strategy} renderMs={renderMs} label="Dashboard metrics" />

      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        <div className="rounded-xl border border-gray-200 bg-white p-6">
          <h2 className="font-semibold text-gray-700 mb-3">Clerk Identity</h2>
          <div className="space-y-2 text-sm">
            <div className="flex justify-between">
              <span className="text-gray-400">User ID</span>
              <span className="font-mono text-xs text-gray-600 truncate max-w-[180px]">{userId}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-gray-400">Display name</span>
              <span className="text-gray-700">{displayName}</span>
            </div>
          </div>
          <p className="text-xs text-gray-500 mt-4">
            auth() and currentUser() are always dynamic - they read request headers.
            Wrapping them in use cache will throw or produce wrong data.
          </p>
        </div>

        <div className="rounded-xl border border-gray-200 bg-white p-6">
          <h2 className="font-semibold text-gray-700 mb-3">App Profile</h2>
          <div className="space-y-2 text-sm">
            <div className="flex justify-between">
              <span className="text-gray-400">Plan</span>
              <span className={`font-medium capitalize ${planColor(profile.plan)}`}>
                {profile.plan}
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-gray-400">Purchases</span>
              <span className="text-gray-700">{profile.purchaseCount}</span>
            </div>
          </div>
          <p className="text-xs text-gray-500 mt-4">
            Under <strong>use cache</strong>, this profile is cached per userId.
            Switch users to test whether data leaks.
          </p>
        </div>
      </div>

      {/* Role-based content block */}
      <div>
        <h2 className="text-sm font-semibold text-gray-500 uppercase tracking-wide mb-3">
          Role-Based Content
        </h2>
        {orgId ? (
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            <div className="rounded-xl border border-gray-200 bg-white p-6">
              <h3 className="font-semibold text-gray-700 mb-3">Organization</h3>
              <div className="space-y-2 text-sm">
                <div className="flex justify-between">
                  <span className="text-gray-400">Org ID</span>
                  <span className="font-mono text-xs text-gray-600 truncate max-w-[180px]">{orgId}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-gray-400">Role</span>
                  <span className={`font-medium text-sm ${orgRole === "org:admin" ? "text-purple-600" : "text-gray-700"}`}>
                    {orgRole ?? "member"}
                  </span>
                </div>
              </div>
            </div>

            {orgRole === "org:admin" ? (
              <div className="rounded-xl border border-purple-200 bg-purple-50 p-6">
                <h3 className="font-semibold text-purple-700 mb-2">Admin-only section</h3>
                <p className="text-sm text-purple-600">
                  You have <strong>org:admin</strong> role - this block is only visible to admins.
                  Under <strong>use cache</strong>, cached role checks can leak this content to
                  non-admins if the cache key doesn&apos;t include the role.
                </p>
                <p className="text-xs text-purple-400 mt-2">
                  Safe pattern: always include role in the cacheTag, or keep role checks outside
                  the cache boundary.
                </p>
              </div>
            ) : (
              <div className="rounded-xl border border-gray-200 bg-gray-50 p-6">
                <h3 className="font-semibold text-gray-500 mb-2">Member view</h3>
                <p className="text-sm text-gray-500">
                  You are a <strong>member</strong> - admin content is hidden. Switch to an admin
                  account to test whether role-gated blocks cache correctly.
                </p>
              </div>
            )}
          </div>
        ) : (
          <div className="rounded-xl border border-gray-200 bg-gray-50 p-4 text-sm text-gray-500">
            No active organization. Use the switcher in the nav to join or create one - then come
            back here to test role-based caching.
          </div>
        )}
      </div>

      <div className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-800">
        <strong>Experiment to run:</strong> Sign in as two different users. Under{" "}
        <strong>use cache</strong>, does User B see User A&apos;s profile? The cache key includes
        userId here - but removing it would cause a leak. That&apos;s the deliberate edge case.
      </div>
    </div>
  );
}

export default function DashboardPage({
  searchParams,
}: Readonly<{ searchParams: SearchParams }>) {
  return (
    <Suspense fallback={<div className="h-64 animate-pulse rounded-xl bg-gray-100" />}>
      <DashboardContent searchParams={searchParams} />
    </Suspense>
  );
}
