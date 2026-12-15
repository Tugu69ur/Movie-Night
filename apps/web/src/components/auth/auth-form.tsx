
"use client";

import { useId, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import {
  credentialsSchema,
  phoneNumberSchema,
  phoneOtpSchema,
} from "@movienight/types";
import { Button } from "@/components/ui/button";
import { getSupabaseBrowserClient } from "@/lib/supabase/browser";
import { routes, safeNext } from "@/lib/routes";

export type AuthMode = "login" | "signup";

type FieldErrors = Partial<Record<"email" | "password", string>>;
type OAuthProvider = "google" | "facebook";

const OAUTH_ERROR =
  "Гадаад бүртгэлээр нэвтэрч чадсангүй. Дахин оролдоно уу.";

export function AuthForm({
  mode,
  next,
  authError,
}: {
  mode: AuthMode;
  next: string | null;
  authError?: "oauth_failed" | undefined;
}) {
  const router = useRouter();

  const emailId = useId();
  const passwordId = useId();
  const phoneId = useId();
  const codeId = useId();

  const [fields, setFields] = useState<FieldErrors>({});
  const [formError, setFormError] = useState<string | null>(
    authError === "oauth_failed" ? OAUTH_ERROR : null,
  );
  const [notice, setNotice] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [phone, setPhone] = useState("");
  const [phoneCode, setPhoneCode] = useState("");
  const [codeSent, setCodeSent] = useState(false);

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
      const found: FieldErrors = {};

      for (const issue of parsed.error.issues) {
        const key = issue.path[0];

        if (
          (key === "email" || key === "password") &&
          found[key] === undefined
        ) {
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

    try {
      const supabase = getSupabaseBrowserClient();

      const result =
        mode === "login"
          ? await supabase.auth.signInWithPassword(parsed.data)
          : await supabase.auth.signUp(parsed.data);

      if (result.error !== null) {
        setFormError(
          authFailureMessage(
            result.error.code,
            mode === "login"
              ? "Нэвтэрч чадсангүй. Имэйл, нууц үгээ шалгаад дахин оролдоно уу."
              : "Бүртгэл үүсгэж чадсангүй. Мэдээллээ шалгаад дахин оролдоно уу.",
          ),
        );
        return;
      }

      if (result.data.session === null) {
        setNotice(
          "Имэйл хаягаа баталгаажуулах холбоосыг шалгаад нэвтэрнэ үү.",
        );
        return;
      }

      router.replace(safeNext(next));
    } catch (cause) {
      console.error("Email authentication failed", cause);
      setFormError("Нэвтрэх хүсэлт амжилтгүй боллоо. Дахин оролдоно уу.");
    } finally {
      setBusy(false);
    }
  }

  async function signInWithProvider(provider: OAuthProvider) {
    setFormError(null);
    setNotice(null);
    setBusy(true);

    try {
      const callbackUrl = new URL(
        routes.authCallback(safeNext(next), mode),
        window.location.origin,
      );

      const { error } =
        await getSupabaseBrowserClient().auth.signInWithOAuth({
          provider,
          options: {
            redirectTo: callbackUrl.toString(),
          },
        });

      if (error !== null) {
        setFormError(OAUTH_ERROR);
        setBusy(false);
      }
    } catch (cause) {
      console.error(`${provider} authentication could not start`, cause);
      setFormError(OAUTH_ERROR);
      setBusy(false);
    }
  }

  async function requestPhoneCode() {
    setFormError(null);
    setNotice(null);

    const parsed = phoneNumberSchema.safeParse(
      phone.trim().replace(/[\s()-]/g, ""),
    );

    if (!parsed.success) {
      setFormError(
        "Утасны дугаараа улсын кодтой, + тэмдэгтээр оруулна уу. Жишээ: +97699112233",
      );
      return;
    }

    setBusy(true);

    try {
      const { error } =
        await getSupabaseBrowserClient().auth.signInWithOtp({
          phone: parsed.data,
          options: {
            shouldCreateUser: true,
          },
        });

      if (error !== null) {
        setFormError(
          authFailureMessage(
            error.code,
            "SMS код илгээж чадсангүй. Дугаараа шалгаад дахин оролдоно уу.",
          ),
        );
        return;
      }

      setPhone(parsed.data);
      setPhoneCode("");
      setCodeSent(true);
      setNotice("Баталгаажуулах кодыг SMS-ээр илгээлээ.");
    } catch (cause) {
      console.error("Phone verification code request failed", cause);
      setFormError(
        "SMS код илгээж чадсангүй. Түр хүлээгээд дахин оролдоно уу.",
      );
    } finally {
      setBusy(false);
    }
  }

  async function verifyPhoneCode() {
    setFormError(null);
    setNotice(null);

    const phoneResult = phoneNumberSchema.safeParse(phone);
    const codeResult = phoneOtpSchema.safeParse(phoneCode.trim());

    if (!phoneResult.success) {
      setFormError("Утасны дугаараа шалгаад дахин оруулна уу.");
      return;
    }

    if (!codeResult.success) {
      setFormError("SMS-ээр ирсэн 6 оронтой кодыг оруулна уу.");
      return;
    }

    setBusy(true);

    try {
      const { data, error } =
        await getSupabaseBrowserClient().auth.verifyOtp({
          phone: phoneResult.data,
          token: codeResult.data,
          type: "sms",
        });

      if (error !== null) {
        setFormError(
          authFailureMessage(
            error.code,
            "Код буруу эсвэл хугацаа нь дууссан байна.",
          ),
        );
        return;
      }

      if (data.session === null) {
        setFormError("Нэвтрэх боломжгүй боллоо. Дахин код авна уу.");
        return;
      }

      router.replace(safeNext(next));
    } catch (cause) {
      console.error("Phone verification failed", cause);
      setFormError(
        "Утасны дугаарыг баталгаажуулж чадсангүй. Дахин оролдоно уу.",
      );
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="flex flex-col gap-6">
      {/* Email authentication */}
      <form
        onSubmit={onSubmit}
        method="post"
        noValidate
        className="flex flex-col gap-4"
      >
        <Field
          id={emailId}
          name="email"
          type="email"
          label="Имэйл хаяг"
          autoComplete="email"
          error={fields.email}
        />

        <Field
          id={passwordId}
          name="password"
          type="password"
          label="Нууц үг"
          autoComplete={
            mode === "login" ? "current-password" : "new-password"
          }
          error={fields.password}
        />

        <Button
          type="submit"
          variant="accent"
          size="lg"
          disabled={busy}
          className="mt-2 h-12 w-full text-sm font-semibold shadow-[0_6px_24px_rgb(230_49_62_/_0.18)] transition-all hover:shadow-[0_8px_30px_rgb(230_49_62_/_0.28)]"
        >
          {busy
            ? mode === "login"
              ? "Нэвтэрч байна…"
              : "Бүртгэл үүсгэж байна…"
            : mode === "login"
              ? "Нэвтрэх"
              : "Бүртгүүлэх"}
        </Button>
      </form>

      {/* Divider */}
      <div
        className="flex items-center gap-4 text-[11px] font-medium uppercase tracking-[0.16em] text-ink-faint"
        aria-hidden="true"
      >
        <span className="h-px flex-1 bg-border/70" />
        эсвэл
        <span className="h-px flex-1 bg-border/70" />
      </div>

      {/* Social authentication */}
      <div className="grid grid-cols-2 gap-3">
        <Button
          type="button"
          variant="surface"
          disabled={busy}
          onClick={() => void signInWithProvider("google")}
          className="h-11 border border-border/70 bg-surface-raised text-sm transition-colors hover:border-border hover:bg-surface"
        >
          Google
        </Button>

        <Button
          type="button"
          variant="surface"
          disabled={busy}
          onClick={() => void signInWithProvider("facebook")}
          className="h-11 border border-border/70 bg-surface-raised text-sm transition-colors hover:border-border hover:bg-surface"
        >
          Facebook
        </Button>
      </div>

      {/* Phone authentication */}
      <section className="flex flex-col gap-4 border-t border-border/60 pt-5">
        <div>
          <h2 className="text-sm font-semibold text-ink">
            Утасны дугаараар нэвтрэх
          </h2>
          <p className="mt-1 text-xs leading-relaxed text-ink-faint">
            SMS баталгаажуулах код ашиглан нэвтэрнэ үү.
          </p>
        </div>

        <div className="flex flex-col gap-2">
          <label
            htmlFor={phoneId}
            className="text-xs font-medium text-ink-muted"
          >
            Утасны дугаар
          </label>

          <input
            id={phoneId}
            type="tel"
            inputMode="tel"
            autoComplete="tel"
            value={phone}
            onChange={(event) => {
              setPhone(event.target.value);
              setCodeSent(false);
              setNotice(null);
            }}
            placeholder="+976 9911 2233"
            className="h-11 w-full rounded-card border border-border/70 bg-surface-raised px-4 text-sm text-ink outline-none transition-all placeholder:text-ink-faint focus:border-accent/70 focus:ring-2 focus:ring-accent/10"
          />
        </div>

        {codeSent ? (
          <>
            <div className="flex flex-col gap-2">
              <label
                htmlFor={codeId}
                className="text-xs font-medium text-ink-muted"
              >
                Баталгаажуулах код
              </label>

              <input
                id={codeId}
                type="text"
                inputMode="numeric"
                autoComplete="one-time-code"
                maxLength={6}
                value={phoneCode}
                onChange={(event) =>
                  setPhoneCode(
                    event.target.value.replace(/\D/g, "").slice(0, 6),
                  )
                }
                placeholder="000000"
                className="h-12 w-full rounded-card border border-border/70 bg-surface-raised px-4 text-center text-lg font-semibold tracking-[0.5em] text-ink outline-none transition-all placeholder:text-ink-faint focus:border-accent/70 focus:ring-2 focus:ring-accent/10"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <Button
                type="button"
                variant="accent"
                disabled={busy || phoneCode.trim().length !== 6}
                onClick={() => void verifyPhoneCode()}
                className="h-11 text-sm"
              >
                Баталгаажуулах
              </Button>

              <Button
                type="button"
                variant="surface"
                disabled={busy}
                onClick={() => void requestPhoneCode()}
                className="h-11 border border-border/70 text-sm"
              >
                Код дахин авах
              </Button>
            </div>
          </>
        ) : (
          <Button
            type="button"
            variant="surface"
            disabled={busy}
            onClick={() => void requestPhoneCode()}
            className="h-11 w-full border border-border/70 bg-surface-raised text-sm transition-colors hover:border-accent/40"
          >
            SMS код авах
          </Button>
        )}
      </section>

      {/* Authentication feedback */}
      {formError !== null ? (
        <p
          role="alert"
          className="rounded-card border border-danger/20 bg-danger/5 px-3 py-2.5 text-sm leading-relaxed text-danger"
        >
          {formError}
        </p>
      ) : null}

      {notice !== null ? (
        <p
          role="status"
          className="rounded-card border border-accent/20 bg-accent/5 px-3 py-2.5 text-sm leading-relaxed text-accent"
        >
          {notice}
        </p>
      ) : null}
    </div>
  );
}

function authFailureMessage(
  code: string | undefined,
  fallback: string,
): string {
  const messages: Record<string, string> = {
    email_address_invalid: "Имэйл хаяг буруу байна.",
    email_not_confirmed:
      "Имэйл хаягаа баталгаажуулсны дараа нэвтэрнэ үү.",
    invalid_credentials: "Имэйл эсвэл нууц үг буруу байна.",
    invalid_otp: "Код буруу байна. Шинэ код авч дахин оролдоно уу.",
    over_email_send_rate_limit:
      "Имэйл илгээх хүсэлт хэт олон байна. Түр хүлээгээд оролдоно уу.",
    over_sms_send_rate_limit:
      "SMS хүсэлт хэт олон байна. Түр хүлээгээд дахин оролдоно уу.",
    phone_provider_disabled:
      "Утасны дугаараар нэвтрэх тохиргоог Supabase дээр идэвхжүүлнэ үү.",
    signup_disabled: "Шинэ бүртгэл үүсгэх боломжгүй байна.",
    sms_provider_disabled:
      "SMS илгээхийн тулд Supabase дээр SMS provider тохируулна уу.",
    sms_send_failed:
      "SMS илгээж чадсангүй. Дугаараа шалгаад дахин оролдоно уу.",
    user_already_exists:
      "Энэ имэйлээр бүртгэл аль хэдийн үүссэн байна.",
    weak_password: "Илүү хүчтэй нууц үг сонгоно уу.",
    otp_expired:
      "Кодын хугацаа дууссан байна. Шинэ код авч дахин оролдоно уу.",
  };

  return messages[code ?? ""] ?? fallback;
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
      <label
        htmlFor={id}
        className="text-xs font-medium text-ink-muted"
      >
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
        className="h-12 w-full rounded-card border border-border/70 bg-surface-raised px-4 text-sm text-ink outline-none transition-all placeholder:text-ink-faint focus:border-accent/70 focus:ring-2 focus:ring-accent/10 aria-[invalid=true]:border-danger/70"
      />

      {error !== undefined ? (
        <p id={errorId} className="text-xs text-danger">
          {error}
        </p>
      ) : null}
    </div>
  );
}
