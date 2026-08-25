"use client";

import { createContext, createElement, useContext, useMemo, type ReactNode } from "react";
import type { ApiClient } from "./client";
import { createApiClient } from "./client";
import type { MovieNightClient } from "./supabase";

/**
 * The context every hook reads its client from.
 *
 * `"use client"` sits at the top because Next needs it and Metro ignores it — the one directive
 * that is safe in a shared package. Everything below is plain React.
 */
const ApiClientContext = createContext<ApiClient | null>(null);

export interface MovieNightProviderProps {
  /** A caller-configured Supabase client. Pass this, or `api`, but not neither. */
  supabase?: MovieNightClient;
  /** An already-built client, for tests and for callers that memoise it themselves. */
  api?: ApiClient;
  children: ReactNode;
}

export function MovieNightProvider({ supabase, api, children }: MovieNightProviderProps) {
  const value = useMemo(() => {
    if (api !== undefined) return api;
    if (supabase === undefined) {
      throw new Error("MovieNightProvider needs either a `supabase` client or a built `api`");
    }
    return createApiClient(supabase);
  }, [api, supabase]);

  // createElement rather than JSX so this file needs no JSX runtime configuration in Metro,
  // Next and vitest independently.
  return createElement(ApiClientContext.Provider, { value }, children);
}

/** The bound API client. Throws rather than returning null, so callers need no null check. */
export function useApi(): ApiClient {
  const api = useContext(ApiClientContext);
  if (api === null) {
    throw new Error("useApi must be used inside a MovieNightProvider");
  }
  return api;
}

export { ApiClientContext };
