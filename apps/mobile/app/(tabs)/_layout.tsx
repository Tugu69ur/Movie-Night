import { Tabs } from "expo-router";
import { Text, type ColorValue } from "react-native";

/**
 * The four viewer tabs. No admin — that is web-only by decision, not by omission.
 *
 * The icons are text glyphs rather than an icon font: adding `@expo/vector-icons` pulls a
 * multi-megabyte font set in for four symbols, and the tab bar is labelled anyway, so the glyph
 * is decorative. It is marked `accessibilityElementsHidden` for that reason.
 */
function TabIcon({ glyph, color }: { glyph: string; color: ColorValue }) {
  return (
    <Text
      accessibilityElementsHidden
      importantForAccessibility="no"
      style={{ color, fontSize: 18 }}
    >
      {glyph}
    </Text>
  );
}

export default function TabsLayout() {
  return (
    <Tabs
      screenOptions={{
        headerStyle: { backgroundColor: "#0B0B10" },
        headerTintColor: "#F4F4F5",
        headerShadowVisible: false,
        sceneStyle: { backgroundColor: "#0B0B10" },
        tabBarStyle: { backgroundColor: "#16161E", borderTopColor: "#2C2C3A" },
        tabBarActiveTintColor: "#FF4757",
        tabBarInactiveTintColor: "#8B8B95",
      }}
    >
      <Tabs.Screen
        name="index"
        options={{
          title: "Home",
          tabBarIcon: ({ color }) => <TabIcon glyph="◉" color={color} />,
        }}
      />
      <Tabs.Screen
        name="categories"
        options={{
          title: "Categories",
          tabBarIcon: ({ color }) => <TabIcon glyph="▦" color={color} />,
        }}
      />
      <Tabs.Screen
        name="search"
        options={{
          title: "Search",
          tabBarIcon: ({ color }) => <TabIcon glyph="⌕" color={color} />,
        }}
      />
      <Tabs.Screen
        name="profile"
        options={{
          title: "Profile",
          tabBarIcon: ({ color }) => <TabIcon glyph="☰" color={color} />,
        }}
      />
    </Tabs>
  );
}
