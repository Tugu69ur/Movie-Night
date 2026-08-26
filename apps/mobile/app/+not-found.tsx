import { Link, Stack } from "expo-router";
import { Text, View } from "react-native";

/**
 * Where a bad deep link lands.
 *
 * `movienight://film/does-not-exist` and a mistyped universal link both arrive here, so this is
 * a real screen rather than a debug fallback — it has to offer a way back into the app.
 */
export default function NotFoundScreen() {
  return (
    <>
      <Stack.Screen options={{ title: "Not found" }} />
      <View className="bg-ground flex-1 items-center justify-center gap-3 p-6">
        <Text className="text-ink text-xl font-bold">That link goes nowhere.</Text>
        <Text className="text-ink-muted text-center text-sm leading-5">
          The film may have been unpublished, or the address may be wrong.
        </Text>
        <Link href="/" className="text-accent pt-2 text-base font-semibold">
          Go to Home
        </Link>
      </View>
    </>
  );
}
