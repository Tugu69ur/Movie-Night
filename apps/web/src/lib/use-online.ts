"use client";

import { useSyncExternalStore } from "react";

/**
 * Whether the browser believes it has a connection.
 *
 * `useSyncExternalStore` rather than `useState` + `useEffect`: the server snapshot is fixed at
 * `true`, so the first client render matches the HTML and React never has to reconcile a
 * hydration mismatch on a page that happened to load while offline.
 *
 * `navigator.onLine` is a floor, not a guarantee — it reports whether a network interface
 * exists, so a captive portal or a dead router still reads as online. That is why the offline
 * *messages* come from failed requests (`isOfflineError`) and this only drives the banner: the
 * signal is reliable when it says "no", which is the case worth interrupting someone for.
 */
function subscribe(onChange: () => void): () => void {
  window.addEventListener("online", onChange);
  window.addEventListener("offline", onChange);
  return () => {
    window.removeEventListener("online", onChange);
    window.removeEventListener("offline", onChange);
  };
}

export function useOnline(): boolean {
  return useSyncExternalStore(
    subscribe,
    () => navigator.onLine,
    () => true,
  );
}
