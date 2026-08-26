import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import * as SecureStore from "expo-secure-store";
import { Platform } from "react-native";
import { clientEnv } from "./env";

/**
 * Tokens live in the device keychain, not in AsyncStorage.
 *
 * A refresh token is a bearer credential with a long life; AsyncStorage is plain unencrypted
 * files that any backup or rooted device reads. `expo-secure-store` is the Keychain on iOS and
 * EncryptedSharedPreferences on Android.
 *
 * SecureStore has no web implementation, and `expo start --web` is a real path here, so the web
 * build falls through to supabase-js's own default storage rather than crashing on import.
 *
 * Every method swallows its errors: a keychain read can fail on a locked device, and the right
 * answer to "we could not read the session" is a signed-out app, not a crash on launch.
 */
const secureStorage = {
  getItem: async (key: string): Promise<string | null> => {
    try {
      return await SecureStore.getItemAsync(key);
    } catch {
      return null;
    }
  },
  setItem: async (key: string, value: string): Promise<void> => {
    try {
      await SecureStore.setItemAsync(key, value);
    } catch {
      // A failed write means the next launch signs in again, which beats taking the app down.
    }
  },
  removeItem: async (key: string): Promise<void> => {
    try {
      await SecureStore.deleteItemAsync(key);
    } catch {
      // Same: signing out locally is best-effort; the server session is what actually matters.
    }
  },
};

/**
 * One client for the life of the process.
 *
 * Each instance owns an auth-refresh timer, and a second one races the first for the refresh
 * token — the same reason the web client is memoised for the life of the tab.
 */
let client: SupabaseClient | null = null;

export function getSupabaseClient(): SupabaseClient {
  if (client === null) {
    const env = clientEnv();
    client = createClient(env.supabaseUrl, env.supabaseAnonKey, {
      auth: {
        ...(Platform.OS === "web" ? {} : { storage: secureStorage }),
        autoRefreshToken: true,
        persistSession: true,
        // There is no URL to read a session back out of on a device; deep links into the app
        // are film links, never auth callbacks.
        detectSessionInUrl: false,
      },
    });
  }
  return client;
}
