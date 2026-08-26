import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { AppState, Platform } from "react-native";
import type { Credentials, Viewer } from "@movienight/types";
import { getSupabaseClient } from "./supabase";

interface SessionValue {
  viewer: Viewer | null;
  /** True until the persisted session has been read back off the keychain. */
  loading: boolean;
  signIn: (credentials: Credentials) => Promise<void>;
  signUp: (credentials: Credentials) => Promise<void>;
  signOut: () => Promise<void>;
}

const SessionContext = createContext<SessionValue | null>(null);

/**
 * The session, owned in one place.
 *
 * `onAuthStateChange` is the only writer: sign-in, sign-up, sign-out and the silent token
 * refresh all funnel through it, so there is no path where the UI's idea of who is signed in
 * and the client's disagree.
 *
 * The app starts in `loading` rather than signed-out. Reading the keychain is asynchronous, and
 * a provider that reports "signed out" for those first frames makes every signed-in screen
 * flash its empty state on launch.
 */
export function SessionProvider({ children }: { children: ReactNode }) {
  const supabase = getSupabaseClient();
  const [viewer, setViewer] = useState<Viewer | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;

    void supabase.auth.getSession().then(({ data }) => {
      if (!active) return;
      const user = data.session?.user;
      setViewer(user === undefined ? null : { id: user.id, email: user.email ?? null });
      setLoading(false);
    });

    const { data: subscription } = supabase.auth.onAuthStateChange((_event, session) => {
      const user = session?.user;
      setViewer(user === undefined ? null : { id: user.id, email: user.email ?? null });
      setLoading(false);
    });

    return () => {
      active = false;
      subscription.subscription.unsubscribe();
    };
  }, [supabase]);

  /**
   * Refresh only while the app is in front.
   *
   * supabase-js's timer assumes a browser tab that is either open or gone. A backgrounded app is
   * neither: the OS suspends the timer, and it wakes up to fire a refresh with a token that
   * expired an hour ago. Driving it from `AppState` is what Supabase recommends for React Native.
   */
  useEffect(() => {
    if (Platform.OS === "web") return;

    const subscription = AppState.addEventListener("change", (state) => {
      if (state === "active") supabase.auth.startAutoRefresh();
      else supabase.auth.stopAutoRefresh();
    });

    if (AppState.currentState === "active") supabase.auth.startAutoRefresh();

    return () => {
      subscription.remove();
      supabase.auth.stopAutoRefresh();
    };
  }, [supabase]);

  const value = useMemo<SessionValue>(
    () => ({
      viewer,
      loading,
      signIn: async (credentials) => {
        const { error } = await supabase.auth.signInWithPassword(credentials);
        if (error !== null) throw new Error(error.message);
      },
      signUp: async (credentials) => {
        const { error } = await supabase.auth.signUp(credentials);
        if (error !== null) throw new Error(error.message);
      },
      signOut: async () => {
        const { error } = await supabase.auth.signOut();
        if (error !== null) throw new Error(error.message);
      },
    }),
    [supabase, viewer, loading],
  );

  return <SessionContext.Provider value={value}>{children}</SessionContext.Provider>;
}

export function useSession(): SessionValue {
  const value = useContext(SessionContext);
  if (value === null) throw new Error("useSession must be used inside a <SessionProvider>");
  return value;
}

/** Just the viewer, for the many screens that need who but not how. */
export function useViewer(): Viewer | null {
  return useSession().viewer;
}
