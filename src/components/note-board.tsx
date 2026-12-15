import { Ionicons } from "@expo/vector-icons";
import { randomUUID } from "expo-crypto";
import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type ComponentRef,
} from "react";
import {
  ActivityIndicator,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

import BoardNoteCard from "@/components/board-note";
import BoardNoteEditor from "@/components/board-note-editor";
import { useAppTheme } from "@/contexts/app-theme";
import { useBoard } from "@/hooks/use-board";
import {
  clamp,
  NOTE_COLORS,
  type BoardNote,
  type NoteContent,
} from "@/utils/board";
import { heavyClick, selectionTick } from "@/utils/haptics";

export default function NoteBoard({
  owner,
  boardId = "general",
  name = "Tablero",
}: {
  owner: string;
  boardId?: string;
  name?: string;
}) {
  const { colors, darkMode } = useAppTheme();
  const { notes, ready, error, saving, update, retry } = useBoard(
    owner,
    boardId,
  );
  const [board, setBoard] = useState({ width: 0, height: 0 });
  const viewport = useRef<ComponentRef<typeof View>>(null);
  const scroll = useRef<ComponentRef<typeof ScrollView>>(null);
  const scrollY = useRef(0);
  const viewportTop = useRef(0);
  const extentRef = useRef(0);
  const [extent, setExtent] = useState(0);
  const [dragging, setDragging] = useState(false);
  const contentHeight = Math.max(
    board.height,
    extent,
    ...notes.map((note) => (Math.max(0, note.y) + 1) * board.height),
  );
  useEffect(() => {
    extentRef.current = contentHeight;
  }, [contentHeight]);

  const getScrollY = useCallback(() => scrollY.current, []);
  const drag = useCallback(
    (pointerY: number, bottom: number) => {
      const height = Math.max(extentRef.current, bottom + 160);
      extentRef.current = height;
      setExtent((previous) => Math.max(previous, height));
      const localY = pointerY - viewportTop.current;
      const delta = localY > board.height - 64 ? 10 : localY < 64 ? -10 : 0;
      const next = clamp(
        scrollY.current + delta,
        Math.max(0, height - board.height),
      );
      if (next !== scrollY.current) {
        scrollY.current = next;
        scroll.current?.scrollTo({ y: next, animated: false });
      }
      return scrollY.current;
    },
    [board.height],
  );
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [editing, setEditing] = useState<BoardNote | null | undefined>(
    undefined,
  );
  const [deleting, setDeleting] = useState<BoardNote | null>(null);
  const newNoteId = useRef<string | null>(null);
  const selected = notes.find((note) => note.id === selectedId);
  const accent = darkMode ? colors.grass : colors.forest;

  const select = useCallback((id: string) => {
    setSelectedId(id);
  }, []);

  const move = useCallback(
    (id: string, x: number, y: number) => {
      void update((previous) =>
        previous.map((note) =>
          note.id === id ? { ...note, x: clamp(x), y: Math.max(0, y) } : note,
        ),
      );
    },
    [update],
  );

  const toggle = useCallback(
    (id: string, itemId: string) => {
      update((previous) =>
        previous.map((note) =>
          note.id === id
            ? {
                ...note,
                items: note.items.map((item) =>
                  item.id === itemId
                    ? { ...item, completed: !item.completed }
                    : item,
                ),
              }
            : note,
        ),
      );
    },
    [update],
  );

  async function saveContent(content: NoteContent) {
    let saved: boolean;
    if (editing) {
      if (!notes.some((note) => note.id === editing.id)) return false;
      saved = await update((previous) =>
        previous.map((note) =>
          note.id === editing.id ? { ...note, ...content } : note,
        ),
      );
    } else {
      const id = (newNoteId.current ??= randomUUID());
      saved = await update((previous) => [
        ...previous.filter((note) => note.id !== id),
        {
          id,
          ...content,
          x: previous.length % 2 ? 0.52 : 0.03,
          y:
            (board.height > 0 ? scrollY.current / board.height : 0) +
            0.03 +
            (Math.floor(previous.length / 2) % 3) * 0.25,
        },
      ]);
      if (saved) setSelectedId(id);
    }
    if (saved) setEditing(undefined);
    return saved;
  }

  return (
    <SafeAreaView
      edges={["left", "right"]}
      style={[styles.screen, { backgroundColor: colors.background }]}
    >
      <View style={styles.toolbar}>
        <Text numberOfLines={1} style={[styles.title, { color: colors.text }]}>
          {name}
        </Text>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Crear nota"
          disabled={!ready || saving}
          accessibilityState={{ disabled: !ready || saving }}
          onPress={() => {
            selectionTick();
            newNoteId.current = randomUUID();
            setEditing(null);
          }}
          style={[
            styles.action,
            { backgroundColor: colors.forest, opacity: ready ? 1 : 0.4 },
          ]}
        >
          <Ionicons name="add" size={25} color="#FFFFFF" />
        </Pressable>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Editar nota seleccionada"
          disabled={!selected || saving}
          accessibilityState={{ disabled: !selected || saving }}
          onPress={() => {
            if (!selected) return;
            selectionTick();
            setEditing(selected);
          }}
          style={[
            styles.action,
            { backgroundColor: colors.surface, opacity: selected ? 1 : 0.35 },
          ]}
        >
          <Ionicons name="create-outline" size={23} color={accent} />
        </Pressable>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Eliminar nota seleccionada"
          disabled={!selected || saving}
          accessibilityState={{ disabled: !selected || saving }}
          onPress={() => {
            if (!selected) return;
            selectionTick();
            setDeleting(selected);
          }}
          style={[
            styles.action,
            { backgroundColor: colors.surface, opacity: selected ? 1 : 0.35 },
          ]}
        >
          <Ionicons
            name="trash-outline"
            size={22}
            color={darkMode ? "#FFA6A6" : "#A83236"}
          />
        </Pressable>
      </View>

      {error && (
        <View
          style={[styles.error, { backgroundColor: colors.surface }]}
          accessibilityLiveRegion="polite"
        >
          <Text style={{ flex: 1, color: colors.text, fontSize: 13 }}>
            {error}
          </Text>
          <Pressable
            accessibilityRole="button"
            onPress={retry}
            style={styles.retry}
          >
            <Text style={{ color: accent, fontWeight: "700" }}>Reintentar</Text>
          </Pressable>
        </View>
      )}
      <View
        ref={viewport}
        pointerEvents={saving ? "none" : "auto"}
        style={[
          styles.board,
          { backgroundColor: colors.surface, borderColor: colors.border },
        ]}
        onLayout={({ nativeEvent: { layout } }) => {
          viewport.current?.measureInWindow((_, y) => {
            viewportTop.current = y;
          });
          setBoard((previous) =>
            previous.width === layout.width && previous.height === layout.height
              ? previous
              : { width: layout.width, height: layout.height },
          );
        }}
      >
        <ScrollView
          ref={scroll}
          scrollEnabled={!dragging}
          onScroll={(event) => {
            scrollY.current = event.nativeEvent.contentOffset.y;
          }}
          scrollEventThrottle={16}
          nestedScrollEnabled
          contentContainerStyle={{ height: contentHeight }}
        >
          <Pressable
            style={StyleSheet.absoluteFill}
            onPress={() => setSelectedId(null)}
            accessible={false}
          />
          {!ready && !error && (
            <ActivityIndicator
              style={styles.loading}
              color={accent}
              accessibilityLabel="Cargando notas"
            />
          )}
          {ready && notes.length === 0 && (
            <View pointerEvents="none" style={styles.empty}>
              <Ionicons name="albums-outline" size={36} color={accent} />
              <Text
                style={{ color: colors.secondaryText, textAlign: "center" }}
              >
                Toca + para crear tu primer post-it.
              </Text>
            </View>
          )}
          {ready &&
            board.width > 20 &&
            board.height > 20 &&
            notes.map((note, layer) => (
              <BoardNoteCard
                key={note.id}
                saving={saving}
                note={note}
                board={board}
                layer={selectedId === note.id ? notes.length + 1 : layer + 1}
                selected={selectedId === note.id}
                onSelect={select}
                onMove={move}
                onToggle={toggle}
                getScrollY={getScrollY}
                onDrag={drag}
                onDragging={setDragging}
              />
            ))}
        </ScrollView>
      </View>
      <View style={styles.status}></View>
      {notes.length > 0 && (
        <ScrollView
          horizontal
          style={styles.selector}
          contentContainerStyle={styles.selectorContent}
          showsHorizontalScrollIndicator={false}
        >
          {notes.map((note) => (
            <Pressable
              key={note.id}
              accessibilityRole="button"
              accessibilityLabel={`Seleccionar y traer al frente: ${note.title || "Sin título"}`}
              accessibilityState={{ selected: note.id === selectedId }}
              onPress={() => {
                select(note.id);
                scroll.current?.scrollTo({
                  y: Math.max(0, note.y * board.height - 20),
                  animated: true,
                });
              }}
              style={[
                styles.chip,
                {
                  backgroundColor: NOTE_COLORS[note.color].background,
                  borderColor: note.id === selectedId ? accent : "transparent",
                },
              ]}
            >
              <Text
                numberOfLines={1}
                style={{ color: NOTE_COLORS[note.color].text, fontSize: 10 }}
              >
                {note.title || "Sin título"}
              </Text>
            </Pressable>
          ))}
        </ScrollView>
      )}
      {editing !== undefined && (
        <BoardNoteEditor
          note={editing}
          onClose={() => setEditing(undefined)}
          onSave={saveContent}
        />
      )}
      <Modal
        visible={deleting !== null}
        transparent
        animationType="fade"
        onRequestClose={() => setDeleting(null)}
      >
        <View style={styles.backdrop}>
          <View
            style={[styles.dialog, { backgroundColor: colors.surface }]}
            accessibilityViewIsModal
          >
            <Text style={[styles.emptyTitle, { color: colors.text }]}>
              ¿Eliminar esta nota?
            </Text>
            <Text style={{ color: colors.secondaryText }}>
              {deleting?.title || "Sin título"}
            </Text>
            <View style={styles.dialogActions}>
              <Pressable
                accessibilityRole="button"
                style={styles.dialogButton}
                onPress={() => setDeleting(null)}
              >
                <Text style={{ color: colors.text }}>Cancelar</Text>
              </Pressable>
              <Pressable
                accessibilityRole="button"
                style={[
                  styles.dialogButton,
                  { backgroundColor: "#A83236", borderRadius: 10 },
                ]}
                disabled={saving}
                onPress={async () => {
                  if (!deleting) return;
                  heavyClick();
                  const saved = await update((previous) =>
                    previous.filter((note) => note.id !== deleting.id),
                  );
                  if (saved) {
                    setSelectedId(null);
                    setDeleting(null);
                  }
                }}
              >
                <Text style={{ color: "#FFFFFF", fontWeight: "700" }}>
                  Eliminar
                </Text>
              </Pressable>
            </View>
          </View>
        </View>
      </Modal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, paddingHorizontal: 16, paddingTop: 5, paddingBottom: 10 },
  toolbar: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    marginBottom: 6,
    flexShrink: 0,
  },
  title: { flex: 1, fontSize: 28, fontWeight: "700" },
  action: {
    width: 44,
    height: 44,
    borderRadius: 12,
    alignItems: "center",
    justifyContent: "center",
  },
  instructions: { fontSize: 12, lineHeight: 18, marginVertical: 14 },
  board: { flex: 1, borderWidth: 1, borderRadius: 16, overflow: "hidden" },
  loading: { flex: 1 },
  empty: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    padding: 20,
    gap: 14,
  },
  emptyTitle: { fontSize: 19, fontWeight: "700", textAlign: "center" },
  status: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    paddingVertical: 5,
  },
  selection: { flex: 1, fontSize: 11 },
  selector: { flexGrow: 0, flexShrink: 0, height: 22, maxHeight: 22 },
  selectorContent: { gap: 4 },
  chip: {
    height: 22,
    maxWidth: 70,
    paddingHorizontal: 6,
    borderRadius: 5,
    borderWidth: 1,
    justifyContent: "center",
  },
  error: {
    flexDirection: "row",
    gap: 10,
    alignItems: "center",
    paddingHorizontal: 12,
    borderRadius: 12,
    marginBottom: 12,
  },
  retry: { minHeight: 48, justifyContent: "center" },
  backdrop: {
    flex: 1,
    backgroundColor: "#00000070",
    alignItems: "center",
    justifyContent: "center",
    padding: 24,
  },
  dialog: {
    width: "100%",
    maxWidth: 360,
    borderRadius: 18,
    padding: 22,
    gap: 16,
  },
  dialogActions: { flexDirection: "row", justifyContent: "flex-end", gap: 12 },
  dialogButton: {
    minHeight: 44,
    paddingHorizontal: 16,
    justifyContent: "center",
  },
});
