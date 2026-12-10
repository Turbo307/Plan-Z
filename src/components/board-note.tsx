import { Ionicons } from "@expo/vector-icons";
import { useEffect, useMemo, useState } from "react";
import { Animated, PanResponder, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";

import { clamp, NOTE_COLORS, noteLayout, notePosition, type BoardNote, type BoardSize } from "@/utils/board";

type Props = {
  note: BoardNote;
  board: BoardSize;
  layer: number;
  selected: boolean;
  saving?: boolean;
  onSelect: (id: string) => void;
  onMove: (id: string, x: number, y: number) => void;
  onToggle: (id: string, itemId: string) => void;
};

export default function BoardNoteCard({ note, board, layer, selected, saving = false, onSelect, onMove, onToggle }: Props) {
  const palette = NOTE_COLORS[note.color];
  const [headerHeight, setHeaderHeight] = useState(44);
  const [contentHeight, setContentHeight] = useState(44);
  const layout = useMemo(() => noteLayout(board, headerHeight, note.items.length ? contentHeight : 0),
    [board, headerHeight, contentHeight, note.items.length]);
  const origin = notePosition(note, board, layout);
  const [position] = useState(() => new Animated.ValueXY(origin));

  useEffect(() => {
    if (!saving) position.setValue({ x: origin.x, y: origin.y });
  }, [position, origin.x, origin.y, saving]);

  const responder = useMemo(() => {
    function move(dx: number, dy: number, finished: boolean) {
      const x = Math.max(layout.inset, clamp(origin.x + dx, layout.maxX));
      const y = Math.max(layout.inset, clamp(origin.y + dy, layout.maxY));
      position.setValue({ x, y });
      if (finished) onMove(note.id, x / board.width, y / board.height);
    }
    return PanResponder.create({
      onStartShouldSetPanResponder: () => true,
      onMoveShouldSetPanResponder: () => true,
      onPanResponderGrant: () => onSelect(note.id),
      onPanResponderMove: (_, gesture) => move(gesture.dx, gesture.dy, false),
      onPanResponderRelease: (_, gesture) => move(gesture.dx, gesture.dy, true),
      onPanResponderTerminate: (_, gesture) => move(gesture.dx, gesture.dy, true),
      onPanResponderTerminationRequest: () => false,
    });
  }, [layout.inset, layout.maxX, layout.maxY, origin.x, origin.y, position, note.id, board.width, board.height, onMove, onSelect]);

  return (
    <Animated.View style={[
      styles.note,
      {
        width: layout.width, height: layout.height, zIndex: layer,
        backgroundColor: palette.background,
        borderColor: selected ? palette.text : "transparent",
        transform: position.getTranslateTransform(),
      },
    ]}>
      <View
        {...responder.panHandlers}
        style={styles.header}
        onLayout={({ nativeEvent: { layout: measured } }) => setHeaderHeight(measured.height)}
        accessible accessibilityRole="button"
        accessibilityState={{ selected }}
        accessibilityLabel={`Seleccionar nota: ${note.title || "Sin título"}`}
        accessibilityHint="Arrastra para moverla. Usa los botones del tablero para editar o eliminar."
        accessibilityActions={[
          { name: "activate", label: "Seleccionar nota" },
          { name: "left", label: "Mover a la izquierda" },
          { name: "right", label: "Mover a la derecha" },
          { name: "up", label: "Mover hacia arriba" },
          { name: "down", label: "Mover hacia abajo" },
        ]}
        onAccessibilityAction={({ nativeEvent: { actionName } }) => {
          onSelect(note.id);
          if (actionName === "activate") return;
          const x = Math.max(layout.inset, clamp(origin.x + (actionName === "left" ? -20 : actionName === "right" ? 20 : 0), layout.maxX));
          const y = Math.max(layout.inset, clamp(origin.y + (actionName === "up" ? -20 : actionName === "down" ? 20 : 0), layout.maxY));
          onMove(note.id, x / board.width, y / board.height);
        }}
      >
        <Ionicons name="reorder-two" size={18} color={palette.text} />
        <Text numberOfLines={2} style={[styles.title, { color: palette.text }]}>{note.title || "Nota"}</Text>
      </View>
      {note.items.length > 0 && (
        <ScrollView
          style={{ height: layout.bodyHeight, flexGrow: 0 }}
          contentContainerStyle={styles.items}
          onContentSizeChange={(_, height) => setContentHeight(height)}
          nestedScrollEnabled
        >
          {note.items.map((item) => (
            <Pressable
              key={item.id} style={styles.item}
              accessibilityRole="checkbox" accessibilityState={{ checked: item.completed }}
              accessibilityLabel={item.text}
              onPress={() => { onSelect(note.id); onToggle(note.id, item.id); }}
            >
              <Ionicons name={item.completed ? "checkbox" : "square-outline"} size={17} color={palette.text} />
              <Text style={[
                styles.itemText,
                { color: palette.text, opacity: item.completed ? 0.65 : 1,
                  textDecorationLine: item.completed ? "line-through" : "none" },
              ]}>{item.text}</Text>
            </Pressable>
          ))}
        </ScrollView>
      )}
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  note: { position: "absolute", left: 0, top: 0, borderRadius: 10, borderWidth: 2, overflow: "hidden", boxShadow: "0px 2px 5px #00000020" },
  header: { flexDirection: "row", alignItems: "center", gap: 4, minHeight: 44, paddingHorizontal: 7, paddingVertical: 8 },
  title: { flex: 1, fontSize: 13, lineHeight: 18, fontWeight: "700" },
  items: { paddingHorizontal: 8, paddingBottom: 4 },
  item: { flexDirection: "row", gap: 6, alignItems: "flex-start", minHeight: 44, paddingVertical: 10 },
  itemText: { flex: 1, fontSize: 12, lineHeight: 18 },
});
