"use client";

import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { MovieNightProvider } from "@movienight/api";
import { ToastProvider } from "@/components/ui/toast";
import { getSupabaseBrowserClient } from "@/lib/supabase/browser";
import type { Viewer } from "@movienight/types";

const ViewerContext = createContext<Viewer | null>(null);

/**
 * The signed-in viewer, or `null`. Read by the account area, the player and the home rails.
 *
 * This is a display-level identity, not an authorisation decision: it comes from the session
 * cookie, which the browser controls. Anything that gates data is gated by RLS, and anything a
 * Server Component decides uses `getViewer()`, which asks the auth server.
 */
export function useViewer(): Viewer | null {
  return useContext(ViewerContext);
}

/**
 * The client-side environment: a query cache, the shared api client, and the session.
 *
 * `viewer` arrives from the server so the first paint already knows whether to draw "Continue
 * watching" — a client-side session lookup would flash the signed-out layout on every load. It
 * is then kept in state rather than used directly, because signing in is a client-side
 * navigation and Next reuses shared layouts across those: without this, the header and the rails
 * would keep the session the root layout was rendered with until the next full page load.
 */
export function Providers({ viewer, children }: { viewer: Viewer | null; children: ReactNode }) {
  const router = useRouter();
  const [currentViewer, setCurrentViewer] = useState(viewer);

  // A single client per tab. Created in state, never at module scope: a module-level cache is
  // shared between requests on the server and leaks one viewer's data into another's render.
  const [queryClient] = useState(
    () =>
      new QueryClient({
        defaultOptions: {
          queries: { staleTime: 60_000, refetchOnWindowFocus: false, retry: 1 },
        },
      }),
  );

  const [supabase] = useState(getSupabaseBrowserClient);

  // The server is authoritative on a fresh render; adopt whatever it just told us.
  useEffect(() => {
    setCurrentViewer(viewer);
  }, [viewer]);

  useEffect(() => {
    const { data } = supabase.auth.onAuthStateChange((event, session) => {
      if (event !== "SIGNED_IN" && event !== "SIGNED_OUT" && event !== "USER_UPDATED") return;

      const user = session?.user;
      setCurrentViewer(user === undefined ? null : { id: user.id, email: user.email ?? null });

      // Whoever is asking has changed, so everything cached was fetched as somebody else.
      queryClient.clear();

      // Signing in navigates, and the destination is server-rendered with the new cookie — a
      // `refresh()` alongside that navigation aborts its RSC request and strands the viewer on
      // the form. Signing out stays put, so there it is the only way to re-run the server.
      if (event !== "SIGNED_IN") router.refresh();
    });

    return () => data.subscription.unsubscribe();
  }, [queryClient, router, supabase]);

  return (
    <QueryClientProvider client={queryClient}>
      <MovieNightProvider supabase={supabase}>
        <ViewerContext.Provider value={currentViewer}>
          <ToastProvider>{children}</ToastProvider>
        </ViewerContext.Provider>
      </MovieNightProvider>
    </QueryClientProvider>
  );
}
