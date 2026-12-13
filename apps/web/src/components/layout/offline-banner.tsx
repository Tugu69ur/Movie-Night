"use client";

import { useOnline } from "@/lib/use-online";

/**
 * The one piece of chrome that appears only when something is wrong.
 *
 * A viewer whose connection has dropped sees every action fail for reasons the page cannot
 * explain one control at a time — a favourite that will not save, a search that never returns.
 * Saying it once, at the top, is what turns a broken site into a paused one.
 *
 * `role="status"` and not `alert`: losing a connection is worth announcing, not worth
 * interrupting whatever the screen reader is in the middle of saying. It sits in the normal
 * flow rather than over the header, because a banner that covers the navigation is its own
 * small emergency.
 */
export function OfflineBanner() {
  const online = useOnline();
  if (online) return null;

  return (
    <div
      role="status"
      aria-live="polite"
      className="bg-surface-raised px-4 py-2.5 text-center text-sm text-ink"
    >
      <span aria-hidden="true" className="mr-2 text-danger">
        ●
      </span>
      Та интернэтгүй байна. Дэлгэц дээрх кино хэвээр үлдэнэ, шинэ мэдээлэл холболт сэргэхэд ачаална.
    </div>
  );
}
