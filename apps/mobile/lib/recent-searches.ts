import { useCallback, useSyncExternalStore } from "react";

/**
 * The last few searches, for the life of the app process.
 *
 * Deliberately in memory rather than on disk. Persisting them needs a storage dependency the
 * project has not adopted — `expo-secure-store` is the keychain, and a search history is not a
 * credential — so rather than smuggle one in under Phase 5, this survives tab switches and
 * navigation but not a cold launch. Swapping the two functions below for an async store is the
 * whole change if that is wanted later.
 */
const MAX = 6;

let searches: readonly string[] = [];
const listeners = new Set<() => void>();

function emit(): void {
  for (const listener of listeners) listener();
}

export function rememberSearch(term: string): void {
  const trimmed = term.trim();
  if (trimmed === "") return;
  // Case-insensitive de-dupe, most recent first: searching "tram" twice should not fill the list
  // with "tram".
  const lower = trimmed.toLowerCase();
  searches = [trimmed, ...searches.filter((entry) => entry.toLowerCase() !== lower)].slice(0, MAX);
  emit();
}

export function clearSearches(): void {
  searches = [];
  emit();
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

function getSnapshot(): readonly string[] {
  return searches;
}

/** Reads the store and re-renders on change, without a provider around the whole app. */
export function useRecentSearches(): {
  recent: readonly string[];
  remember: (term: string) => void;
  clear: () => void;
} {
  const recent = useSyncExternalStore(subscribe, getSnapshot, getSnapshot);
  return {
    recent,
    remember: useCallback((term: string) => {
      rememberSearch(term);
    }, []),
    clear: useCallback(() => {
      clearSearches();
    }, []),
  };
}
