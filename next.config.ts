import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Enables `use cache`, cacheLife, and cacheTag directives.
  // Makes all data fetching dynamic by default; caching is explicit opt-in.
  cacheComponents: true,
};

export default nextConfig;
