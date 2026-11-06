/**
 * Environment schemas.
 *
 * These describe *values*, not variable names: web reads `NEXT_PUBLIC_SUPABASE_URL` and mobile
 * reads `EXPO_PUBLIC_SUPABASE_URL`, and each app maps its own names onto these shapes. Putting
 * the prefixes in here would drag a host runtime's conventions into a shared package.
 */
import { z } from "zod";
import { videoProviderSchema } from "./enums";

/**
 * Safe to ship to a browser or a phone. Anon key only — RLS is what protects the data.
 *
 * `bunnyCdnBaseUrl` lives here rather than in the server schema because it is a hostname, not a
 * secret: the player is a Client Component and has to build the HLS URL itself, and a variable read
 * only on the server cannot reach it. It was server-only until a real library proved the point —
 * the page rendered a `<video>` pointed at the global `cdn.bunnycdn.net/Assets` fallback, which
 * 403s for any library served from its own pull zone. The account key, the read-only key and the
 * webhook secret stay on the server; this one can only ever name a public edge host.
 */
export const clientEnvSchema = z.object({
  supabaseUrl: z.url(),
  supabaseAnonKey: z.string().min(20),
  bunnyCdnBaseUrl: z.url().optional(),
});

/**
 * Server-only. The service role key bypasses RLS entirely, so it must never leave a route
 * handler or a migration (CLAUDE.md rule 5).
 *
 * The Bunny keys are the same kind of thing for the same reason: the account key authorises
 * uploads and the read-only key is the webhook signing secret. Both are optional so that
 * `videoProvider: "stub"` still validates on a machine that has never heard of Bunny.
 *
 * `bunnyCdnBaseUrl` is inherited from the client schema rather than declared here: it is a public
 * hostname the player needs in the browser. `videoProvider` does need to be server-side, because a
 * client that knew the deployment uploaded real video would show admin-only copy.
 */
export const serverEnvSchema = clientEnvSchema.extend({
  // Only Bunny's signed webhook writes without an admin session. Uploading or looking up a
  // Bunny asset must not require this Supabase-only secret.
  supabaseServiceRoleKey: z.string().min(20).optional(),
  videoProvider: videoProviderSchema.default("stub"),
  bunnyApiKey: z.string().min(1).optional(),
  bunnyReadOnlyKey: z.string().min(1).optional(),
  bunnyLibraryId: z.coerce.number().int().positive().optional(),
});

export type ClientEnv = z.infer<typeof clientEnvSchema>;
export type ServerEnv = z.infer<typeof serverEnvSchema>;
