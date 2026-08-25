import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  reactStrictMode: true,
  // Shared packages ship TypeScript source, so there is no build step to go stale.
  transpilePackages: ["@movienight/types", "@movienight/api"],
  typedRoutes: true,
  images: {
    remotePatterns: [{ protocol: "https", hostname: "*.supabase.co", pathname: "/storage/v1/**" }],
  },
};

export default nextConfig;
