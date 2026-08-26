import { ActivityIndicator, Pressable, Text, View } from "react-native";
import { describeError, isOfflineError } from "@movienight/api";

/**
 * The four states every list and detail screen owes the viewer.
 *
 * Phase 7 audits these; having one component for them means that audit is a read of this file
 * rather than a crawl through every screen.
 */

export function LoadingState({ label = "Loading" }: { label?: string }) {
  return (
    <View className="flex-1 items-center justify-center gap-3 py-16">
      <ActivityIndicator color="#F0B429" />
      <Text className="text-ink-faint text-sm">{label}</Text>
    </View>
  );
}

export function EmptyState({ title, body }: { title: string; body?: string }) {
  return (
    <View className="bg-surface m-4 items-center gap-2 rounded-card px-6 py-12">
      <Text className="text-ink text-center text-base font-semibold">{title}</Text>
      {body === undefined ? null : (
        <Text className="text-ink-muted text-center text-sm leading-5">{body}</Text>
      )}
    </View>
  );
}

/**
 * A failed query, with the retry that makes it recoverable.
 *
 * The message is shown rather than swallowed: on a phone the difference between "you are
 * offline" and "that film is gone" decides whether the viewer waits or gives up, and a generic
 * "Something went wrong" tells them neither.
 *
 * What it shows is `describeError`, not `error.message`. An `ApiError` message names the query
 * that failed and sometimes the column that failed to parse — the right thing in a log, and
 * unreadable on a phone. The same map runs on the web, so the two apps say the same sentence
 * about the same failure.
 */
export function ErrorState({ error, onRetry }: { error: Error; onRetry?: () => void }) {
  const offline = isOfflineError(error);

  return (
    <View className="bg-surface m-4 items-center gap-3 rounded-card px-6 py-12">
      <Text className="text-ink text-center text-base font-semibold">
        {offline ? "No connection." : "That did not load."}
      </Text>
      <Text className="text-ink-muted text-center text-sm leading-5">
        {describeError(error, "The catalogue did not answer. Trying again usually sorts it.")}
      </Text>
      {onRetry === undefined ? null : (
        <Pressable
          accessibilityRole="button"
          onPress={onRetry}
          className="bg-accent mt-2 rounded-pill px-5 py-2.5 active:opacity-80"
        >
          <Text className="text-accent-ink text-sm font-semibold">Try again</Text>
        </Pressable>
      )}
    </View>
  );
}
