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
        <div className="relative aspect-16/10 w-full overflow-hidden rounded-card bg-surface-raised">
          {category.artwork_url !== null ? (
            <Image
              src={category.artwork_url}
              alt=""
              fill
              sizes="(min-width: 1024px) 30vw, (min-width: 640px) 45vw, 90vw"
              className="object-cover transition-transform duration-500 group-hover:scale-[1.04]"
            />
          ) : null}
          <div
            aria-hidden="true"
            className="absolute inset-0 bg-gradient-to-t from-ground via-ground/45 to-transparent"
          />
          <h2 className="absolute right-5 bottom-4 left-5 font-display text-section font-semibold text-balance text-ink transition-colors group-hover:text-accent">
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
