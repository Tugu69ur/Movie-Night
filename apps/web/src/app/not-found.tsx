import Link from "next/link";
import { buttonClasses } from "@/components/ui/button";
import { Container } from "@/components/ui/container";
import { routes } from "@/lib/routes";

/**
 * The only `not-found.tsx` in the app, so it serves every `notFound()` call: a film at
 * `/film/[slug]`, a category at `/category/[slug]`, and a category admin page. Naming a film
 * unconditionally meant a mistyped category slug told the viewer there was no film, which reads
 * as the wrong site rather than a broken link — so the copy stays deliberately noun-free.
 */
export default function NotFound() {
  return (
    <Container className="flex min-h-[60vh] flex-col items-center justify-center gap-4 text-center">
      <p className="text-xs font-bold tracking-[0.2em] text-accent uppercase">404</p>
      <h1 className="font-display text-title font-semibold text-balance">Энд юу ч алга.</h1>
      <p className="max-w-md text-sm leading-relaxed text-ink-muted">
        Холбоос хуучирсан эсвэл хуудас нийтлэгдэхээ больсон байж магадгүй. Киноны сан хэвээрээ
        байгаа.
      </p>
      <div className="mt-2 flex flex-wrap items-center justify-center gap-3">
        <Link href={routes.home()} className={buttonClasses("accent", "md")}>
          Нүүр рүү буцах
        </Link>
        <Link href={routes.categories()} className={buttonClasses("surface", "md")}>
          Ангилал үзэх
        </Link>
      </div>
    </Container>
  );
}
