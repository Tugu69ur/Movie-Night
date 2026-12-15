import { z } from "zod";

/**
 * Email + password credentials, as the sign-in and sign-up forms collect them.
 *
 * The minimum length mirrors GoTrue's own default rather than inventing a stricter one here: a
 * client-side rule the server does not share is a form that rejects a password the service would
 * have accepted, and the user has no way to find out which of the two is lying.
 */
export const credentialsSchema = z.object({
  email: z.email({ message: "Enter a valid email address." }),
  password: z.string().min(6, { message: "Passwords are at least 6 characters." }),
});

export type Credentials = z.infer<typeof credentialsSchema>;

export const phoneNumberSchema = z.string().regex(/^\+[1-9]\d{7,14}$/);

export const phoneOtpSchema = z.string().regex(/^\d{6}$/);
