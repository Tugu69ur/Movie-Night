"use client";

import { useId, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { credentialsSchema } from "@movienight/types";
import { Button } from "@/components/ui/button";
import { getSupabaseBrowserClient } from "@/lib/supabase/browser";
import { safeNext } from "@/lib/routes";

export type AuthMode = "login" | "signup";

type FieldErrors = Partial<Record<"email" | "password", string>>;

/**
 * Sign in and sign up, from one component.
 *
 * The two flows differ by a single call and a single success path, so splitting them into two
 * files would duplicate the validation, the error rendering and the redirect — the parts most
 * likely to drift apart.
 *
 * `react-hook-form` is deliberately absent: it arrives in Phase 4 for the film form, which has
 * twenty fields and an upload. Two inputs do not need it, and Zod is doing the validation either
 * way (CLAUDE.md rule 2).
 */
export function AuthForm({ mode, next }: { mode: AuthMode; next: string | null }) {
  const router = useRouter();
  const emailId = useId();
  const passwordId = useId();

  const [fields, setFields] = useState<FieldErrors>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setFormError(null);
    setNotice(null);

    const data = new FormData(event.currentTarget);
    const parsed = credentialsSchema.safeParse({
      email: data.get("email"),
      password: data.get("password"),
    });

    if (!parsed.success) {
      // Read straight off `issues` rather than a flatten helper: the first message per field is
      // all a two-input form can show, and this survives Zod's helper surface changing under it.
      const found: FieldErrors = {};
      for (const issue of parsed.error.issues) {
        const key = issue.path[0];
        if ((key === "email" || key === "password") && found[key] === undefined) {
          found[key] =
            key === "email"
              ? "Зөв имэйл хаяг оруулна уу."
              : "Нууц үг дор хаяж 6 тэмдэгттэй байна.";
        }
      }
      setFields(found);
      return;
    }

    setFields({});
    setBusy(true);

    const supabase = getSupabaseBrowserClient();
    const result =
      mode === "login"
        ? await supabase.auth.signInWithPassword(parsed.data)
        : await supabase.auth.signUp(parsed.data);

    setBusy(false);

    if (result.error !== null) {
      const authMessages: Record<string, string> = {
        email_address_invalid: "Имэйл хаяг буруу байна.",
        email_not_confirmed: "Имэйл хаягаа баталгаажуулсны дараа нэвтэрнэ үү.",
        invalid_credentials: "Имэйл эсвэл нууц үг буруу байна.",
        over_email_send_rate_limit: "Имэйл илгээх хүсэлт хэт олон байна. Түр хүлээгээд оролдоно уу.",
        signup_disabled: "Шинэ бүртгэл үүсгэх боломжгүй байна.",
        user_already_exists: "Энэ имэйлээр бүртгэл аль хэдийн үүссэн байна.",
        weak_password: "Илүү хүчтэй нууц үг сонгоно уу.",
      };
      setFormError(
        authMessages[result.error.code ?? ""] ??
          (mode === "login"
            ? "Нэвтэрч чадсангүй. Имэйл, нууц үгээ шалгаад дахин оролдоно уу."
            : "Бүртгэл үүсгэж чадсангүй. Мэдээллээ шалгаад дахин оролдоно уу."),
      );
      return;
    }

    // A project with email confirmation on returns a user and no session. Redirecting then would
    // bounce straight back to the form, so say what happened instead.
    if (result.data.session === null) {
      setNotice("Имэйл хаягаа баталгаажуулах холбоосыг шалгаад нэвтэрнэ үү.");
      return;
    }

    // Navigate, and only navigate. The destination is server-rendered with the cookie the
    // sign-in just set, so there is nothing left to refresh — and a `refresh()` here races the
    // navigation, cancels its RSC request, and strands the viewer on this form.
    router.replace(safeNext(next));
  }

  return (
    // `method="post"` matters even though nothing serves a POST here. Submitting before React
    // has hydrated falls back to a native submit, and a form with no method defaults to GET —
    // which puts the password in the query string, the address bar and browser history. POST
    // fails harmlessly instead.
    <form onSubmit={onSubmit} method="post" noValidate className="flex flex-col gap-5">
      <Field
        id={emailId}
        name="email"
        type="email"
        label="Имэйл"
        autoComplete="email"
        error={fields.email}
      />
      <Field
        id={passwordId}
        name="password"
        type="password"
        label="Нууц үг"
        autoComplete={mode === "login" ? "current-password" : "new-password"}
        error={fields.password}
      />

      {formError !== null ? (
        <p role="alert" className="text-sm text-danger">
          {formError}
        </p>
      ) : null}

      {notice !== null ? (
        <p role="status" className="text-sm text-accent">
          {notice}
        </p>
      ) : null}

      <Button type="submit" variant="accent" size="lg" disabled={busy} className="mt-1 w-full">
        {busy
          ? mode === "login"
            ? "Нэвтэрч байна…"
            : "Бүртгэл үүсгэж байна…"
          : mode === "login"
            ? "Нэвтрэх"
            : "Бүртгүүлэх"}
      </Button>
    </form>
  );
}

function Field({
  id,
  name,
  type,
  label,
  autoComplete,
  error,
}: {
  id: string;
  name: string;
  type: string;
  label: string;
  autoComplete: string;
  error: string | undefined;
}) {
  const errorId = `${id}-error`;

  return (
    <div className="flex flex-col gap-2">
      <label htmlFor={id} className="text-xs font-semibold tracking-wide text-ink-faint uppercase">
        {label}
      </label>
      <input
        id={id}
        name={name}
        type={type}
        required
        autoComplete={autoComplete}
        aria-invalid={error !== undefined}
        aria-describedby={error === undefined ? undefined : errorId}
        className="h-11 rounded-card border border-border/70 bg-surface-raised px-4 text-sm text-ink placeholder:text-ink-faint"
      />
      {error !== undefined ? (
        <p id={errorId} className="text-sm text-danger">
          {error}
        </p>
      ) : null}
    </div>
  );
}
