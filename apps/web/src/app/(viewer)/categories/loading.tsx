import { Container } from "@/components/ui/container";
import { Skeleton } from "@/components/ui/skeleton";

/**
 * Scoped to `/categories` rather than to the whole route group on purpose — see the note in
 * `(viewer)/page.tsx`. This route cannot 404, so it can afford to stream its shell.
 */
export default function CategoriesLoading() {
  return (
    <Container className="py-14">
      <span className="sr-only" role="status">
        Loading categories
      </span>
      <Skeleton className="h-9 w-48 rounded-sm" />
      <Skeleton className="mt-4 h-4 w-full max-w-md rounded-sm" />
      <ul className="mt-10 grid grid-cols-1 gap-x-6 gap-y-10 sm:grid-cols-2 lg:grid-cols-3">
        {Array.from({ length: 6 }, (_, index) => (
          <li key={index} className="flex flex-col gap-3">
            <Skeleton className="aspect-16/10 w-full" />
            <Skeleton className="h-4 w-3/4 rounded-sm" />
          </li>
        ))}
      </ul>
    </Container>
  );
}
