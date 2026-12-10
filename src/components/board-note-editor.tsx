import { Ionicons } from "@expo/vector-icons";
import { randomUUID } from "expo-crypto";
import { useRef, useState } from "react";
import { KeyboardAvoidingView, Modal, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

import { useAppTheme } from "@/contexts/app-theme";
import { NOTE_COLORS, randomNoteColor, type BoardNote, type NoteContent, type NoteItem } from "@/utils/board";

export default function BoardNoteEditor({ note, onClose, onSave }: {
  note: BoardNote | null;
  onClose: () => void;
  onSave: (content: NoteContent) => Promise<boolean>;
}) {
  const { colors } = useAppTheme();
  const [title, setTitle] = useState(note?.title ?? "");
  const [color] = useState(() => note?.color ?? randomNoteColor());
  const [items, setItems] = useState<NoteItem[]>(() => note?.items.map((item) => ({ ...item })) ?? [
    { id: randomUUID(), text: "", completed: false },
  ]);
  const palette = NOTE_COLORS[color];
  const [saving, setSaving] = useState(false);
  const savingRef = useRef(false);
  const [error, setError] = useState<string | null>(null);
  const valid = Boolean(title.trim() || items.some((item) => item.text.trim()));

  return (
    <Modal visible animationType="slide" onRequestClose={() => { if (!saving) onClose(); }} presentationStyle="pageSheet">
      <SafeAreaView style={[styles.screen, { backgroundColor: colors.background }]}>
        <KeyboardAvoidingView style={styles.screen} behavior={Platform.OS === "ios" ? "padding" : "height"}>
          <View style={styles.toolbar}>
            <Text style={[styles.heading, { color: colors.text }]}>{note ? "Editar nota" : "Nueva nota"}</Text>
            <Pressable disabled={saving} onPress={onClose} style={styles.iconButton} accessibilityRole="button" accessibilityLabel="Cerrar editor">
              <Ionicons name="close" size={26} color={colors.text} />
            </Pressable>
          </View>
          <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
            <Text style={{ color: colors.secondaryText }}>Escribe tus pendientes, uno por renglón.</Text>
            <View pointerEvents={saving ? "none" : "auto"} style={[styles.paper, { backgroundColor: palette.background }]}>
              <TextInput
                accessibilityLabel="Título de la nota" placeholder="Título (opcional)"
                placeholderTextColor={palette.text}
                value={title} onChangeText={setTitle} maxLength={80} editable={!saving}
                style={[styles.titleInput, { color: palette.text }]}
              />
              {items.map((item, index) => (
                <View key={item.id} style={styles.row}>
                  <Pressable
                    accessibilityRole="checkbox" accessibilityState={{ checked: item.completed }}
                    accessibilityLabel={`Tachar renglón ${index + 1}`}
                    style={styles.iconButton}
                    onPress={() => setItems((previous) => previous.map((entry) => entry.id === item.id ? { ...entry, completed: !entry.completed } : entry))}
                  ><Ionicons name={item.completed ? "checkbox" : "square-outline"} size={22} color={palette.text} /></Pressable>
                  <TextInput
                    accessibilityLabel={`Renglón ${index + 1}`} placeholder="Escribe algo…"
                    placeholderTextColor={palette.text} value={item.text} multiline maxLength={500}
                    editable={!saving} onChangeText={(text) => setItems((previous) => previous.map((entry) => entry.id === item.id ? { ...entry, text } : entry))}
                    style={[styles.itemInput, { color: palette.text, textDecorationLine: item.completed ? "line-through" : "none" }]}
                  />
                  <Pressable
                    style={styles.iconButton} accessibilityRole="button" accessibilityLabel={`Eliminar renglón ${index + 1}`}
                    onPress={() => setItems((previous) => previous.filter((entry) => entry.id !== item.id))}
                  ><Ionicons name="remove-circle-outline" size={20} color={palette.text} /></Pressable>
                </View>
              ))}
              <Pressable
                style={styles.addRow} accessibilityRole="button"
                disabled={saving || items.length >= 50}
                onPress={() => setItems((previous) => [...previous, { id: randomUUID(), text: "", completed: false }])}
              >
                <Ionicons name="add" size={22} color={palette.text} />
                <Text style={{ color: palette.text }}>Añadir renglón</Text>
              </Pressable>
            </View>
          </ScrollView>
          <View style={styles.saveArea}>
            {error && <Text accessibilityRole="alert" style={{ color: colors.text }}>{error}</Text>}
            <Pressable
              accessibilityRole="button" accessibilityState={{ disabled: !valid || saving }} disabled={!valid || saving}
              style={[styles.save, { backgroundColor: colors.forest, opacity: valid ? 1 : 0.45 }]}
              onPress={async () => {
                if (savingRef.current) return;
                savingRef.current = true; setSaving(true); setError(null);
                try {
                  const saved = await onSave({
                title: title.trim(), color,
                items: items.filter((item) => item.text.trim()).map((item) => ({ ...item, text: item.text.trim() })),
                  });
                  if (!saved) setError("No se pudo guardar. Revisa la conexión o recarga el tablero antes de reintentar.");
                } catch { setError("No se pudo guardar la nota. Intenta de nuevo."); }
                finally { savingRef.current = false; setSaving(false); }
              }}
            ><Text style={styles.saveText}>{saving ? "Guardando…" : note ? "Guardar cambios" : "Crear nota"}</Text></Pressable>
          </View>
        </KeyboardAvoidingView>
      </SafeAreaView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  toolbar: { paddingHorizontal: 20, paddingTop: 12, flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
  heading: { fontSize: 24, fontWeight: "700", flex: 1 },
  iconButton: { width: 44, minHeight: 48, alignItems: "center", justifyContent: "center" },
  content: { padding: 20, gap: 18 },
  paper: { padding: 10, borderRadius: 14, gap: 8 },
  titleInput: { fontSize: 20, fontWeight: "700", minHeight: 52, padding: 10 },
  row: { flexDirection: "row", alignItems: "flex-start" },
  itemInput: { flex: 1, minWidth: 0, minHeight: 48, fontSize: 16, lineHeight: 24, paddingVertical: 12 },
  addRow: { flexDirection: "row", alignItems: "center", gap: 8, minHeight: 48, paddingHorizontal: 10 },
  saveArea: { paddingHorizontal: 20, paddingTop: 10, paddingBottom: 16 },
  save: { minHeight: 52, borderRadius: 14, alignItems: "center", justifyContent: "center", padding: 12 },
  saveText: { color: "#FFFFFF", fontSize: 16, fontWeight: "700" },
});
