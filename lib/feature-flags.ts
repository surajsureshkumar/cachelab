// In-memory feature flags — simulates env/config values that can change at runtime.
// Under "use cache", a cached function bakes in the flag value at cache time.
// Toggling the flag won't be seen until the cache is invalidated.

export type FeatureFlags = {
  showBetaBanner: boolean;
  enableNewPricing: boolean;
};

let flags: FeatureFlags = {
  showBetaBanner: false,
  enableNewPricing: false,
};

export function getFeatureFlags(): FeatureFlags {
  return { ...flags };
}

export function toggleFeatureFlag(key: keyof FeatureFlags) {
  flags[key] = !flags[key];
}
