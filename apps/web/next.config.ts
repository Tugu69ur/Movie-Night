import type { NextConfig } from "next";

type RemotePatterns = NonNullable<NonNullable<NextConfig["images"]>["remotePatterns"]>;

/**
 * Where poster and backdrop art may be loaded from.
 *
 * Hosted Supabase Storage is the production answer. The local pattern is derived from the
 * configured project URL rather than hard-coded, so it exists only on a machine actually pointed
 * at the no-Docker fixture stack (docs/PLAN.md §9.2) and never widens a deployed build.
 */
function imagePatterns(): RemotePatterns {
  const patterns: RemotePatterns = [
    { protocol: "https", hostname: "*.supabase.co", pathname: "/storage/v1/**" },
  ];

  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  if (url === undefined) return patterns;

  try {
    const parsed = new URL(url);
    if (parsed.hostname === "127.0.0.1" || parsed.hostname === "localhost") {
      patterns.push({
        protocol: parsed.protocol === "https:" ? "https" : "http",
        hostname: parsed.hostname,
        port: parsed.port,
        pathname: "/storage/v1/**",
      });
    }
  } catch {
    // An unparseable URL is the env schema's problem to report, not this file's.
  }

  const bunnyCdn = process.env.NEXT_PUBLIC_BUNNY_CDN_BASE_URL;
  if (bunnyCdn !== undefined) {
    try {
      const parsed = new URL(bunnyCdn);
      if (parsed.protocol === "https:") {
        patterns.push({ protocol: "https", hostname: parsed.hostname, pathname: "/**" });
      }
    } catch {
      // The deployment's environment validation reports malformed CDN URLs.
    }
  }

  return patterns;
}

/**
 * The fixture server draws stand-in posters as SVG, and Next refuses to serve SVG through the
 * image optimiser without this. It is opt-in per environment on purpose: a public bucket that
 * accepts SVG uploads is a stored-XSS surface, and the CSP below is the mitigation Next itself
 * prescribes when SVG has to be allowed at all.
 */
const localFixture = (() => {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL ?? "";
  return url.includes("127.0.0.1") || url.includes("localhost");
})();

const nextConfig: NextConfig = {
  reactStrictMode: true,
  // Shared packages ship TypeScript source, so there is no build step to go stale.
  transpilePackages: ["@movienight/types", "@movienight/api"],
  typedRoutes: true,
  images: {
    remotePatterns: imagePatterns(),
    dangerouslyAllowSVG: localFixture,
    contentSecurityPolicy: "default-src 'self'; script-src 'none'; sandbox;",
  },
  async redirects() {
    return [
      {
        source: "/:path*",
        has: [{ type: "host", value: "www.8kino.live" }],
        destination: "https://8kino.live/:path*",
        permanent: true,
      },
    ];
  },
};

export default nextConfig;
