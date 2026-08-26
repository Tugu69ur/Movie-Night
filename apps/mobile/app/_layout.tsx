import { Stack } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { GestureHandlerRootView } from "react-native-gesture-handler";
import { Providers } from "@/components/providers";
import "../global.css";

/**
 * The root: providers, then the navigator.
 *
 * `GestureHandlerRootView` has to be the outermost view or the gesture system silently does
 * nothing on Android — swipe-back stops working and nothing logs a reason.
 *
 * The tabs are one route in this stack; film and player are pushed on top of them, which is why
 * a film opens over the tab bar rather than inside it.
 */
export default function RootLayout() {
  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <SafeAreaProvider>
        <Providers>
          <StatusBar style="light" />
          <Stack
            screenOptions={{
              headerStyle: { backgroundColor: "#0B0B0F" },
              headerTintColor: "#F4F4F5",
              headerTitleStyle: { fontWeight: "600" },
              headerShadowVisible: false,
              contentStyle: { backgroundColor: "#0B0B0F" },
            }}
          >
            <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
            <Stack.Screen name="film/[slug]" options={{ title: "", headerTransparent: true }} />
            <Stack.Screen
              name="player/[id]"
              options={{ headerShown: false, orientation: "all", animation: "fade" }}
            />
            <Stack.Screen
              name="category/[slug]"
              options={{ title: "", headerBackButtonDisplayMode: "minimal" }}
            />
            <Stack.Screen name="favorites" options={{ title: "Favourites" }} />
            <Stack.Screen name="history" options={{ title: "Watch history" }} />
            <Stack.Screen
              name="login"
              options={{ presentation: "modal", title: "Sign in", orientation: "portrait" }}
            />
          </Stack>
        </Providers>
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}
