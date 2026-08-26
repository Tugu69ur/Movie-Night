import { useState } from "react";
import { router } from "expo-router";
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  Text,
  TextInput,
  View,
} from "react-native";
import { credentialsSchema } from "@movienight/types";
import { useSession } from "@/lib/session";

/**
 * Sign in, or create an account, in one modal.
 *
 * Validated with `credentialsSchema` — the same schema the web form uses and the same one the
 * server parses — rather than a second set of rules that could reject a password GoTrue would
 * have accepted.
 *
 * Two inputs and plain state, deliberately: `react-hook-form` earns its place on the admin film
 * form's twenty fields, not here.
 */
export default function LoginScreen() {
  const { signIn, signUp } = useSession();
  const [mode, setMode] = useState<"signin" | "signup">("signin");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const submit = async () => {
    setError(null);
    const parsed = credentialsSchema.safeParse({ email, password });
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? "Check your details.");
      return;
    }

    setBusy(true);
    try {
      if (mode === "signin") await signIn(parsed.data);
      else await signUp(parsed.data);
      router.back();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "That did not work.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <KeyboardAvoidingView
      behavior={Platform.OS === "ios" ? "padding" : undefined}
      className="bg-ground flex-1"
    >
      <View className="gap-4 p-6">
        <Text className="text-ink text-2xl font-bold">
          {mode === "signin" ? "Welcome back" : "Create an account"}
        </Text>
        <Text className="text-ink-muted text-sm leading-5">
          Anyone can browse and watch. An account remembers where you stopped and what you saved.
        </Text>

        <View className="gap-2 pt-2">
          <Text className="text-ink-faint text-xs font-semibold uppercase tracking-[2px]">
            Email
          </Text>
          <TextInput
            value={email}
            onChangeText={setEmail}
            autoCapitalize="none"
            autoComplete="email"
            keyboardType="email-address"
            accessibilityLabel="Email"
            className="bg-surface-raised text-ink rounded-card px-4 py-3 text-base"
          />
        </View>

        <View className="gap-2">
          <Text className="text-ink-faint text-xs font-semibold uppercase tracking-[2px]">
            Password
          </Text>
          <TextInput
            value={password}
            onChangeText={setPassword}
            secureTextEntry
            autoCapitalize="none"
            autoComplete={mode === "signin" ? "current-password" : "new-password"}
            accessibilityLabel="Password"
            className="bg-surface-raised text-ink rounded-card px-4 py-3 text-base"
          />
        </View>

        {error === null ? null : <Text className="text-danger text-sm">{error}</Text>}

        <Pressable
          accessibilityRole="button"
          disabled={busy}
          onPress={() => {
            void submit();
          }}
          className="bg-accent mt-2 flex-row items-center justify-center gap-2 rounded-pill px-5 py-3.5 active:opacity-80"
        >
          {busy ? <ActivityIndicator color="#0B0B0F" /> : null}
          <Text className="text-accent-ink text-base font-semibold">
            {mode === "signin" ? "Sign in" : "Sign up"}
          </Text>
        </Pressable>

        <Pressable
          accessibilityRole="button"
          onPress={() => {
            setMode(mode === "signin" ? "signup" : "signin");
            setError(null);
          }}
          className="items-center py-2"
        >
          <Text className="text-accent text-sm font-semibold">
            {mode === "signin" ? "Create an account instead" : "I already have an account"}
          </Text>
        </Pressable>
      </View>
    </KeyboardAvoidingView>
  );
}
