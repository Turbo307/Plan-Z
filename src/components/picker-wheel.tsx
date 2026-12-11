import { useAppTheme } from "@/contexts/app-theme";
import { lightClick } from "@/utils/haptics";
import { type ComponentRef, useEffect, useRef, useState } from "react";
import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";

const ROW = 48;

export default function PickerWheel({
  label,
  items,
  selected,
  onSelect,
  loop = false,
  haptic = false,
}: {
  label: string;
  items: { value: number; label: string }[];
  selected: number;
  onSelect: (value: number) => void;
  loop?: boolean;
  haptic?: boolean;
}) {
  const { colors, darkMode } = useAppTheme();
  const scroll = useRef<ComponentRef<typeof ScrollView>>(null);
  const rows = loop ? [...items, ...items, ...items] : items;
  const [initialOffset] = useState(() => ({
    x: 0,
    y:
      (Math.max(
        0,
        items.findIndex((item) => item.value === selected),
      ) +
        (loop ? items.length : 0)) *
      ROW,
  }));
  const lastValue = useRef(selected);
  const lastOffset = useRef(initialOffset.y);
  const interacting = useRef(false);
  const dragging = useRef(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(
    () => () => {
      if (timer.current !== null) clearTimeout(timer.current);
    },
    [],
  );
  useEffect(() => {
    if (!interacting.current) lastValue.current = selected;
  }, [selected]);

  function indexAt(offset: number) {
    return Math.max(0, Math.min(rows.length - 1, Math.round(offset / ROW)));
  }
  function choose(value: number) {
    if (lastValue.current === value) return;
    lastValue.current = value;
    if (haptic) lightClick();
    onSelect(value);
  }
  function finish(offset: number) {
    if (timer.current !== null) clearTimeout(timer.current);
    if (!interacting.current || !items.length) return;
    interacting.current = false;
    const index = indexAt(offset);
    choose(rows[index].value);
    // Volver a la copia central idéntica al detenerse, conservando ambas
    // copias vecinas para que el siguiente gesto pueda continuar en cualquier dirección
    const centered = loop ? items.length + (index % items.length) : index;
    lastOffset.current = centered * ROW;
    scroll.current?.scrollTo({ y: lastOffset.current, animated: false });
  }
  function finishWhenIdle() {
    if (timer.current !== null) clearTimeout(timer.current);
    timer.current = setTimeout(() => finish(lastOffset.current), 150);
  }
  return (
    <View style={styles.column}>
      <Text style={[styles.heading, { color: colors.secondaryText }]}>
        {label}
      </Text>
      <ScrollView
        ref={scroll}
        style={styles.wheel}
        contentContainerStyle={styles.wheelContent}
        contentOffset={initialOffset}
        nestedScrollEnabled
        snapToInterval={ROW}
        decelerationRate="fast"
        showsVerticalScrollIndicator={false}
        scrollEventThrottle={16}
        onScrollBeginDrag={() => {
          if (timer.current !== null) clearTimeout(timer.current);
          interacting.current = true;
          dragging.current = true;
        }}
        onScroll={(event) => {
          lastOffset.current = event.nativeEvent.contentOffset.y;
          if (!interacting.current || !rows.length) return;
          if (loop || haptic) choose(rows[indexAt(lastOffset.current)].value);
          if (!dragging.current) finishWhenIdle();
        }}
        onMomentumScrollEnd={(event) => {
          dragging.current = false;
          finish(event.nativeEvent.contentOffset.y);
        }}
        onScrollEndDrag={(event) => {
          dragging.current = false;
          lastOffset.current = event.nativeEvent.contentOffset.y;
          finishWhenIdle();
        }}
      >
        {rows.map((item, index) => (
          <Pressable
            key={`${index}-${item.value}`}
            accessibilityRole="button"
            accessibilityLabel={`${label}: ${item.label}`}
            accessibilityState={{ selected: item.value === selected }}
            onPress={() => {
              if (timer.current !== null) clearTimeout(timer.current);
              interacting.current = false;
              choose(item.value);
              const centered = loop
                ? items.length + (index % items.length)
                : index;
              lastOffset.current = centered * ROW;
              scroll.current?.scrollTo({
                y: lastOffset.current,
                animated: !loop,
              });
            }}
            style={[
              styles.wheelItem,
              item.value === selected && {
                backgroundColor: colors.background,
                borderColor: colors.border,
                borderWidth: 1,
              },
            ]}
          >
            <Text
              numberOfLines={1}
              adjustsFontSizeToFit
              style={{
                color:
                  item.value === selected
                    ? darkMode
                      ? colors.grass
                      : colors.forest
                    : colors.secondaryText,
                fontWeight: item.value === selected ? "700" : "400",
              }}
            >
              {item.label}
            </Text>
          </Pressable>
        ))}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  column: { flex: 1, minWidth: 0, gap: 8 },
  heading: { textAlign: "center", fontWeight: "600" },
  wheel: { height: ROW * 3 },
  wheelContent: { paddingVertical: ROW },
  wheelItem: {
    height: ROW,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: 10,
    paddingHorizontal: 4,
  },
});
