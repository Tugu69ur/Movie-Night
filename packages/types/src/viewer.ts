import { z } from "zod";

/**
 * Who is signed in, as far as either UI is concerned.
 *
 * Deliberately not Supabase's `User`: the viewer surfaces need an id and a label, and putting
 * the full auth object into a client component ships app metadata to the browser for no reason.
 * It lives here rather than in an app because web and mobile both need exactly this shape, and
 * a second declaration is the duplication rule 3 exists to prevent.
 */
export const viewerSchema = z.object({
  id: z.uuid(),
  email: z.email().nullable(),
});

export type Viewer = z.infer<typeof viewerSchema>;
