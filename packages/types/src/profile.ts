import { z } from "zod";
import { storagePathSchema, timestampSchema, uuidSchema } from "./common";
import { roleSchema } from "./enums";

/** A `public.profiles` row exactly as the database returns it. */
export const profileRowSchema = z.object({
  id: uuidSchema,
  display_name: z.string().nullable(),
  avatar_path: storagePathSchema.nullable(),
  role: roleSchema,
  created_at: timestampSchema,
});

/** The row plus the public URLs `packages/api` derives from its storage paths. */
export const profileSchema = profileRowSchema.extend({
  avatar_url: z.url().nullable(),
});

/** What a signed-in user may change about themselves. `role` is deliberately absent. */
export const profileUpdateSchema = z.object({
  display_name: z.string().trim().min(1).max(80).nullable(),
  avatar_path: storagePathSchema.nullable().optional(),
});

export type ProfileRow = z.infer<typeof profileRowSchema>;
export type Profile = z.infer<typeof profileSchema>;
export type ProfileUpdate = z.infer<typeof profileUpdateSchema>;
