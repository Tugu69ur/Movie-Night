/**
 * Who is signed in, as far as the UI is concerned.
 *
 * Deliberately not Supabase's `User`: the viewer surfaces need an id and a label, and putting
 * the full auth object into a client component ships app metadata to the browser for no reason.
 * It lives here rather than in `lib/api.ts` so a client component can name the type without
 * importing a `server-only` module.
 */
export interface Viewer {
  id: string;
  email: string | null;
}

/** The label shown in the account menu. Emails are long; the local part is enough. */
export function viewerLabel(viewer: Viewer): string {
  if (viewer.email === null) return "Account";
  const [local] = viewer.email.split("@");
  return local === undefined || local === "" ? viewer.email : local;
}
