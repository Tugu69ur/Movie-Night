import { z } from "zod";
import { slugSchema, storagePathSchema, timestampSchema, uuidSchema } from "./common";

/** A `public.categories` row exactly as the database returns it. */
export const categoryRowSchema = z.object({
  id: uuidSchema,
  name: z.string(),
  slug: slugSchema,
  description: z.string().nullable(),
  artwork_path: storagePathSchema.nullable(),
  sort_order: z.number().int(),
  is_active: z.boolean(),
  created_at: timestampSchema,
  updated_at: timestampSchema,
});

/**
 * The row plus derived values. `artwork_url` is built from the caller's own Supabase client, so
 * the project URL is never baked into a stored row (docs/PLAN.md §5).
 */
export const categorySchema = categoryRowSchema.extend({
  artwork_url: z.url().nullable(),
});

/** Admin create payload. The database supplies `id`, `created_at` and `updated_at`. */
export const categoryInputSchema = z.object({
  name: z.string().trim().min(1).max(80),
  slug: slugSchema,
  description: z.string().trim().max(500).nullable().default(null),
  artwork_path: storagePathSchema.nullable().default(null),
  sort_order: z.number().int().min(0).default(0),
  is_active: z.boolean().default(true),
});

/** Admin update payload: every field optional, none of them positional. */
export const categoryUpdateSchema = categoryInputSchema.partial();

export type CategoryRow = z.infer<typeof categoryRowSchema>;
export type Category = z.infer<typeof categorySchema>;
export type CategoryInput = z.input<typeof categoryInputSchema>;
export type CategoryUpdate = z.infer<typeof categoryUpdateSchema>;
