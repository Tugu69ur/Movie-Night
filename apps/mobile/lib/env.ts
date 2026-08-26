import { clientEnvSchema, type ClientEnv } from "@movienight/types";

/**
 * The app's environment, validated once through the same schema the web app uses.
 *
 * `EXPO_PUBLIC_*` names are spelled out rather than looked up dynamically: Metro inlines these
 * at build time by static substitution, exactly as Next does, so `process.env[name]` would
 * inline nothing and resolve to `undefined` in a release build.
 */
let cached: ClientEnv | null = null;

export function clientEnv(): ClientEnv {
  if (cached !== null) return cached;

  const parsed = clientEnvSchema.safeParse({
    supabaseUrl: process.env.EXPO_PUBLIC_SUPABASE_URL,
    supabaseAnonKey: process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY,
  });

  if (!parsed.success) {
    throw new Error(
      "Supabase environment missing or invalid. Set EXPO_PUBLIC_SUPABASE_URL and " +
        "EXPO_PUBLIC_SUPABASE_ANON_KEY in apps/mobile/.env — see .env.example. On an emulator, " +
        "127.0.0.1 is the emulator itself: use 10.0.2.2 (Android) or your LAN address instead.",
    );
  }

  cached = parsed.data;
  return cached;
}
