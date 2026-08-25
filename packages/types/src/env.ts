/**
 * Environment schemas.
 *
 * These describe *values*, not variable names: web reads `NEXT_PUBLIC_SUPABASE_URL` and mobile
 * reads `EXPO_PUBLIC_SUPABASE_URL`, and each app maps its own names onto these shapes. Putting
 * the prefixes in here would drag a host runtime's conventions into a shared package.
 */
import { z } from "zod";
import { videoProviderSchema } from "./enums";

/** Safe to ship to a browser or a phone. Anon key only — RLS is what protects the data. */
export const clientEnvSchema = z.object({
  supabaseUrl: z.url(),
  supabaseAnonKey: z.string().min(20),
});

/**
 * Server-only. The service role key bypasses RLS entirely, so it must never leave a route
 * handler or a migration (CLAUDE.md rule 5).
 */
export const serverEnvSchema = clientEnvSchema.extend({
  supabaseServiceRoleKey: z.string().min(20),
  videoProvider: videoProviderSchema.default("stub"),
  muxTokenId: z.string().min(1).optional(),
  muxTokenSecret: z.string().min(1).optional(),
  muxWebhookSecret: z.string().min(1).optional(),
});

export type ClientEnv = z.infer<typeof clientEnvSchema>;
export type ServerEnv = z.infer<typeof serverEnvSchema>;
