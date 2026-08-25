import { Text, View } from "react-native";

export default function HomeScreen() {
  return (
    <View className="bg-ground flex-1 items-center justify-center gap-3 px-6">
      <Text className="text-accent text-xs tracking-[3px] uppercase">Movie Night</Text>
      <Text className="text-ink text-center text-2xl font-semibold">Scaffolding is in place.</Text>
      <Text className="text-ink-muted text-center text-base">
        Phase 0 complete. The viewer app arrives in Phase 5.
      </Text>
    </View>
  );
}
