import Image from "next/image";
import Link from "next/link";
import type { Category } from "@movienight/types";
import { routes } from "@/lib/routes";

/**
 * A category tile: wide artwork, name, description.
 *
 * The artwork is decorative — the name is right underneath — so it carries no alt text, and the
 * gradient over it exists to keep the name legible against whatever the art happens to be.
 */
export function CategoryCard({ category }: { category: Category }) {
  return (
    <article>
      <Link href={routes.category(category.slug)} className="group block rounded-card">
        <div className="poster-glow relative aspect-16/10 w-full overflow-hidden rounded-card bg-surface-raised ring-1 ring-white/[0.08] transition-[transform,box-shadow] duration-500 group-hover:-translate-y-1 group-hover:shadow-[0_24px_50px_rgb(0_0_0_/_0.55),0_0_0_1px_rgb(240_180_41_/_0.4)]">
          {category.artwork_url !== null ? (
            <Image
              src={category.artwork_url}
              alt=""
              fill
              sizes="(min-width: 1024px) 30vw, (min-width: 640px) 45vw, 90vw"
              className="object-cover transition-transform duration-700 group-hover:scale-[1.08]"
            />
          ) : null}
          <div
            aria-hidden="true"
            className="absolute inset-0 bg-gradient-to-t from-ground/95 via-ground/35 to-transparent"
          />
          <h2 className="absolute right-5 bottom-4 left-5 font-display text-section font-bold text-balance text-ink transition-colors group-hover:text-accent">
            {category.name}
          </h2>
          {!category.is_active ? (
            <span className="absolute top-3 left-3 rounded-pill bg-ground/85 px-2.5 py-1 text-[0.625rem] font-bold tracking-widest text-accent uppercase">
              Hidden
            </span>
          ) : null}
        </div>
        {category.description !== null ? (
          <p className="mt-3 text-sm leading-relaxed text-ink-muted">{category.description}</p>
        ) : null}
      </Link>
    </article>
  );
}
