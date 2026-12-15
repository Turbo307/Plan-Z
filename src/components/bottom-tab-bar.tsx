import { useAppTheme } from "@/contexts/app-theme";
import { useFloatingActions } from "@/contexts/floating-actions";
import { Ionicons } from "@expo/vector-icons";
import * as Haptics from "expo-haptics";
import type { BottomTabBarProps } from "expo-router/js-tabs";
import { Platform, Pressable, StyleSheet, Text, View } from "react-native";

const icons: Record<string, React.ComponentProps<typeof Ionicons>["name"]> = {
  index: "home-outline",
  calendario: "calendar-outline",
  posts: "grid-outline",
  ajustes: "settings-outline",
};

export default function BottomTabBar({
  state,
  descriptors,
  emitter,
  navigateToTab,
  insets,
}: BottomTabBarProps) {
  const { colors, darkMode } = useAppTheme();
  const { setBarContentHeight } = useFloatingActions();

  return (
    <View
      onLayout={({ nativeEvent }) => {
        setBarContentHeight(nativeEvent.layout.height - insets.bottom);
      }}
      style={[
        styles.bar,
        {
          backgroundColor: colors.surface,
          borderTopColor: colors.border,
          paddingBottom: 2 + insets.bottom,
          paddingLeft: insets.left,
          paddingRight: insets.right,
        },
      ]}
    >
      {state.routes.map((route, index) => {
        const focused = state.index === index;
        const options = descriptors[route.key].options;
        const color = focused
          ? darkMode
            ? colors.grass
            : colors.forest
          : colors.secondaryText;

        return (
          <Pressable
            key={route.key}
            accessibilityRole="tab"
            accessibilityState={{ selected: focused }}
            accessibilityLabel={
              options.tabBarAccessibilityLabel ?? options.title
            }
            style={[
              styles.item,
              {
                backgroundColor: focused
                  ? `${darkMode ? colors.grass : colors.forest}26`
                  : "transparent",
                borderColor: focused
                  ? `${darkMode ? colors.grass : colors.forest}55`
                  : "transparent",
              },
            ]}
            onPress={() => {
              const feedback =
                Platform.OS === "android"
                  ? Haptics.performAndroidHapticsAsync(
                      Haptics.AndroidHaptics.Segment_Frequent_Tick,
                    )
                  : Haptics.selectionAsync();
              void feedback.catch(() => {});

              const event = emitter.emit({
                type: "tabPress",
                target: route.key,
                canPreventDefault: true,
              });
              if (!focused && !event.defaultPrevented) navigateToTab(route.key);
            }}
            onLongPress={() =>
              emitter.emit({ type: "tabLongPress", target: route.key })
            }
          >
            <Ionicons
              name={icons[route.name] ?? "ellipse-outline"}
              size={23}
              color={color}
            />
            <Text
              style={[
                styles.label,
                { color, fontWeight: focused ? "700" : "400" },
              ]}
            >
              {options.title ?? route.name}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  bar: { flexDirection: "row", borderTopWidth: 1, paddingTop: 5 },
  item: {
    flex: 1,
    minHeight: 44,
    alignItems: "center",
    justifyContent: "center",
    gap: 5,
    marginHorizontal: 4,
    paddingVertical: 8,
    borderRadius: 16,
    borderWidth: 1,
  },
  label: { fontSize: 11 },
});
