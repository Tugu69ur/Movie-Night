import { QueryClient, QueryClientProvider, focusManager } from "@tanstack/react-query";
import { MovieNightProvider } from "@movienight/api";
import { useEffect, useState, type ReactNode } from "react";
import { AppState, Platform } from "react-native";
import { getSupabaseClient } from "@/lib/supabase";
import { SessionProvider } from "@/lib/session";

/**
 * Every provider the app needs, in the order it needs them.
 *
 * The Supabase client is built here and handed to `MovieNightProvider`; `packages/api` never
 * constructs one (CLAUDE.md rule 4), which is exactly why the same package serves a browser and
 * a phone without a branch in it.
 */
export function Providers({ children }: { children: ReactNode }) {
  // `useState` with an initialiser, not a module constant: a client created at module scope is
  // shared across fast-refresh reloads and keeps cache from a previous version of the code.
  const [queryClient] = useState(
    () =>
      new QueryClient({
        defaultOptions: {
          queries: {
            // A phone changes network constantly. One retry absorbs a handover; more turns a
            // genuinely offline screen into a thirty-second spinner before it admits it.
            retry: 1,
            staleTime: 30_000,
            // React Query's default refetch-on-focus is a browser concept; on a device the
            // equivalent is AppState, wired below.
            refetchOnWindowFocus: false,
          },
        },
      }),
  );

  const [supabase] = useState(() => getSupabaseClient());

  /**
   * Returning to the app is what "focus" means here, so stale rails refresh when the viewer
   * comes back rather than showing yesterday's catalogue.
   */
  useEffect(() => {
    if (Platform.OS === "web") return;

    const subscription = AppState.addEventListener("change", (state) => {
      focusManager.setFocused(state === "active");
    });

    return () => {
      subscription.remove();
    };
  }, []);

  return (
    <QueryClientProvider client={queryClient}>
      <MovieNightProvider supabase={supabase}>
        <SessionProvider>{children}</SessionProvider>
      </MovieNightProvider>
    </QueryClientProvider>
  );
}
