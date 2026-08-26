"use client";

import { describeError, useIsFavorited, useToggleFavorite } from "@movienight/api";
import { useViewer } from "@/components/providers";
import { buttonClasses } from "@/components/ui/button";
import { useToast } from "@/components/ui/toast";

/**
 * Save a film, or unsave it.
 *
 * Rendered only for a signed-in viewer: favourites are one of the two things an account buys
 * (docs/PLAN.md §1), and a button that exists solely to say "sign in first" is worse than the
 * prompt the page already shows anonymous viewers.
 *
 * The optimistic state lives in the mutation hook — `useToggleFavorite` writes the result
 * straight into the `forFilm` cache entry — so the star flips as soon as the server agrees
 * rather than after a refetch.
 */
export function FavoriteButton({ filmId, title }: { filmId: string; title: string }) {
  const viewer = useViewer();
  const toast = useToast();
  const favorited = useIsFavorited(viewer?.id ?? null, filmId, { enabled: viewer !== null });
  const toggle = useToggleFavorite(viewer?.id ?? "");

  if (viewer === null) return null;

  const saved = favorited.data === true;
  // `aria-pressed` is what carries the state: the star glyph is decorative, and a screen reader
  // that only heard "Favourite" would have no idea whether it was already on.
  return (
    <button
      type="button"
      aria-pressed={saved}
      aria-label={saved ? `Remove ${title} from favourites` : `Add ${title} to favourites`}
      disabled={toggle.isPending || favorited.isPending}
      onClick={() => {
        // The optimistic flip in the hook is undone by its own rollback; what a viewer needs on
        // top of that is to be told, because a star that quietly springs back reads as a bug.
        toggle.mutate(filmId, {
          onError: (cause) => {
            toast.error(describeError(cause, `${title} could not be saved.`));
          },
        });
      }}
      className={buttonClasses(saved ? "accent" : "surface", "sm", "gap-2")}
    >
      <span aria-hidden="true">{saved ? "★" : "☆"}</span>
      {saved ? "Saved" : "Save"}
    </button>
  );
}
