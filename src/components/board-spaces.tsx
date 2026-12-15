import { useAppTheme } from "@/contexts/app-theme";
import { useBoard } from "@/hooks/use-board";
import { lightClick } from "@/utils/haptics";
import { Ionicons } from "@expo/vector-icons";
import { randomUUID } from "expo-crypto";
import { useState } from "react";
import {
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import NoteBoard from "./note-board";

export default function BoardSpaces({ owner }: { owner: string }) {
  const { colors, darkMode } = useAppTheme();
  const deleteColor = darkMode ? "#FFA6A6" : "#A83236";
  const { boards, change, ready, saving, error } = useBoard(owner);
  const [selectedId, setSelectedId] = useState("general");
  const selected = boards.find((board) => board.id === selectedId) ?? boards[0];
  const [dialog, setDialog] = useState<{
    kind: "board_create" | "board_rename" | "board_delete";
    id: string;
    originalName: string;
  } | null>(null);
  const [name, setName] = useState("");
  const [dialogError, setDialogError] = useState("");
  function open(kind: "board_create" | "board_rename", board = selected) {
    if (kind === "board_rename") lightClick();
    setName(kind === "board_create" ? "" : (board?.name ?? ""));
    setDialogError("");
    setDialog({
      kind,
      id: kind === "board_create" ? randomUUID() : board!.id,
      originalName: board?.name ?? "",
    });
  }
  async function submit() {
    if (!dialog) return;
    if (dialog.kind === "board_delete") lightClick();
    const saved = await change(
      dialog.kind,
      dialog.id,
      dialog.kind === "board_delete" ? undefined : name,
    );
    if (saved) {
      if (dialog.kind === "board_create") setSelectedId(dialog.id);
      setDialog(null);
    } else
      setDialogError(
        "No se pudo guardar. Revisa el nombre e inténtalo de nuevo.",
      );
  }
  return (
    <SafeAreaView
      edges={["top"]}
      style={[styles.screen, { backgroundColor: colors.background }]}
    >
      <ScrollView
        horizontal
        style={styles.tabs}
        contentContainerStyle={styles.tabContent}
        showsHorizontalScrollIndicator={false}
      >
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Crear tablero"
          disabled={!ready || saving}
          onPress={() => open("board_create")}
          style={[
            styles.tab,
            styles.add,
            {
              backgroundColor: colors.forest,
              opacity: !ready || saving ? 0.35 : 1,
            },
          ]}
        >
          <Ionicons name="add" size={22} color="#FFFFFF" />
        </Pressable>
        {boards.map((board) => (
          <Pressable
            key={board.id}
            accessibilityRole="button"
            accessibilityState={{ selected: selected?.id === board.id }}
            accessibilityHint="Mantén presionado para editar o eliminar este tablero."
            disabled={!ready || saving}
            onPress={() => setSelectedId(board.id)}
            onLongPress={() => {
              setSelectedId(board.id);
              open("board_rename", board);
            }}
            accessibilityActions={[
              { name: "longpress", label: "Editar tablero" },
            ]}
            onAccessibilityAction={({ nativeEvent }) => {
              if (nativeEvent.actionName === "longpress" && ready && !saving) {
                setSelectedId(board.id);
                open("board_rename", board);
              }
            }}
            style={[
              styles.tab,
              {
                backgroundColor:
                  selected?.id === board.id ? colors.forest : colors.surface,
              },
            ]}
          >
            <Text
              numberOfLines={1}
              style={{
                color: selected?.id === board.id ? "#FFFFFF" : colors.text,
              }}
            >
              {board.name}
            </Text>
          </Pressable>
        ))}
      </ScrollView>
      {!!error && !dialog && (
        <Text style={[styles.error, { color: colors.text }]}>{error}</Text>
      )}
      {selected ? (
        <NoteBoard
          key={selected.id}
          owner={owner}
          boardId={selected.id}
          name={selected.name}
        />
      ) : (
        <View style={styles.empty}>
          <Text style={{ color: colors.secondaryText }}>
            Crea un tablero para organizar tus notas.
          </Text>
        </View>
      )}
      <Modal
        visible={!!dialog}
        transparent
        animationType="fade"
        onRequestClose={() => {
          if (!saving) setDialog(null);
        }}
      >
        <KeyboardAvoidingView
          behavior={Platform.OS === "ios" ? "padding" : "height"}
          style={styles.backdrop}
        >
          <View
            accessibilityViewIsModal
            style={[styles.dialog, { backgroundColor: colors.surface }]}
          >
            <View style={styles.dialogHeader}>
            <Text style={[styles.heading, { flex: 1, color: colors.text }]}>
              {dialog?.kind === "board_create"
                ? "Nuevo tablero"
                : dialog?.kind === "board_rename"
                  ? "Editar tablero"
                  : "¿Eliminar tablero?"}
            </Text>
            {dialog?.kind === "board_rename" && (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Eliminar este tablero"
                disabled={saving}
                style={[styles.button, styles.deleteOption, { backgroundColor: colors.background }]}
                onPress={() => {
                  lightClick();
                  setName(dialog.originalName);
                  setDialogError("");
                  setDialog({ ...dialog, kind: "board_delete" });
                }}
              >
                <Ionicons name="trash-outline" size={20} color={deleteColor} />
              </Pressable>
            )}
            </View>
            {dialog?.kind === "board_delete" ? (
              <Text style={{ color: colors.text }}>
                Se eliminará “{name}” con todas sus notas
              </Text>
            ) : (
              <TextInput
                accessibilityLabel="Nombre del tablero"
                value={name}
                onChangeText={setName}
                maxLength={80}
                autoFocus
                placeholder="Nombre del tablero"
                placeholderTextColor={colors.secondaryText}
                style={[
                  styles.input,
                  { color: colors.text, borderColor: colors.border },
                ]}
              />
            )}
            {!!(dialogError || error) && (
              <Text accessibilityRole="alert" style={{ color: colors.text }}>
                {error || dialogError}
              </Text>
            )}
            <View style={styles.actions}>
              <Pressable
                disabled={saving}
                style={styles.button}
                onPress={() => setDialog(null)}
              >
                <Text style={{ color: colors.text }}>Cancelar</Text>
              </Pressable>
              <Pressable
                disabled={
                  saving || (dialog?.kind !== "board_delete" && !name.trim())
                }
                style={[
                  styles.button,
                  dialog?.kind === "board_delete" && {
                    backgroundColor: "#A83236",
                    borderRadius: 10,
                    paddingHorizontal: 16,
                  },
                ]}
                onPress={() => {
                  void submit();
                }}
              >
                <Text
                  style={{
                    color:
                      dialog?.kind === "board_delete" ? "#FFFFFF" : colors.text,
                    fontWeight: "700",
                  }}
                >
                  {saving
                    ? "Guardando…"
                    : dialog?.kind === "board_delete"
                      ? "Eliminar"
                      : "Guardar"}
                </Text>
              </Pressable>
            </View>
          </View>
        </KeyboardAvoidingView>
      </Modal>
    </SafeAreaView>
  );
}
const styles = StyleSheet.create({
  screen: { flex: 1 },
  heading: { fontWeight: "700", fontSize: 18 },
  dialogHeader: { flexDirection: "row", alignItems: "center", gap: 12 },
  button: {
    minWidth: 44,
    minHeight: 44,
    paddingHorizontal: 10,
    justifyContent: "center",
    alignItems: "center",
  },
  tabs: { flexGrow: 0, flexShrink: 0, maxHeight: 48, marginTop: 8 },
  tabContent: { paddingHorizontal: 16, gap: 8 },
  add: { width: 40, paddingHorizontal: 0, alignItems: "center" },
  deleteOption: {
    flexDirection: "row",
    gap: 8,
    borderRadius: 12,
    alignSelf: "flex-start",
  },
  tab: {
    minHeight: 30,
    maxWidth: 180,
    borderRadius: 12,
    paddingHorizontal: 14,
    justifyContent: "center",
  },
  empty: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
    padding: 24,
  },
  error: { paddingHorizontal: 16 },
  backdrop: {
    flex: 1,
    backgroundColor: "#00000070",
    justifyContent: "center",
    padding: 24,
  },
  dialog: {
    borderRadius: 18,
    padding: 22,
    gap: 16,
    width: "100%",
    maxWidth: 420,
    alignSelf: "center",
  },
  input: {
    borderWidth: 1,
    borderRadius: 10,
    minHeight: 48,
    paddingHorizontal: 12,
  },
  actions: { flexDirection: "row", justifyContent: "flex-end", gap: 12 },
});
