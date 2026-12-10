import ActivityDateField from "@/components/activity-date-field";
import ActivityTimeField from "@/components/activity-time-field";
import { useActivities } from "@/contexts/activities";
import { useAppTheme } from "@/contexts/app-theme";
import {
  dateKey,
  LISTS,
  parseActivityDate,
  RECURRENCES,
  REMINDERS,
  type SavedActivity,
} from "@/utils/activity";
import { heavyClick, softTick } from "@/utils/haptics";
import { timeForStorage } from "@/utils/time";
import { Ionicons } from "@expo/vector-icons";
import { router } from "expo-router";
import { randomUUID } from "expo-crypto";
import { useRef, useState } from "react";
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StatusBar,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

function displayDate(key: string) {
  const [year, month, day] = key.split("-");
  return `${day}/${month}/${year}`;
}

export default function ActivityForm({
  activity,
  initialDate,
}: {
  activity?: SavedActivity;
  initialDate?: string;
}) {
  const { colors, darkMode } = useAppTheme();
  const {
    addActivity,
    updateActivity,
    deleteActivity,
    ready,
    error: loadError,
  } = useActivities();
  const editing = activity !== undefined;
  const [title, setTitle] = useState(activity?.title ?? "");
  const [date, setDate] = useState(() =>
    displayDate(
      activity?.date ??
        (initialDate && /^\d{4}-\d{2}-\d{2}$/.test(initialDate)
          ? initialDate
          : dateKey(new Date())),
    ),
  );
  const [time, setTime] = useState(activity?.time ?? "");
  const [reminder, setReminder] = useState<(typeof REMINDERS)[number]>(
    activity?.reminder ?? "15 minutos antes",
  );
  const [recurrence, setRecurrence] = useState<(typeof RECURRENCES)[number]>(
    activity?.recurrence ?? "No repetir",
  );
  const [list, setList] = useState<(typeof LISTS)[number]>(
    activity?.list ?? "Personal",
  );
  const [showReminders, setShowReminders] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);
  const savingRef = useRef(false);
  const creationId = useRef<string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const busy = saving || deleting;
  const danger = darkMode ? "#FF8A80" : "#C62828";
  const accent = darkMode ? colors.grass : colors.forest;
  const fieldStyle = [
    styles.input,
    {
      backgroundColor: colors.surface,
      borderColor: colors.border,
      color: colors.text,
    },
  ];

  function close() {
    if (router.canGoBack()) router.back();
    else router.replace("/");
  }

  async function save() {
    if (savingRef.current || !ready) return;
    softTick();
    const parsedDate = parseActivityDate(date);
    const savedTime = timeForStorage(time);
    const nextErrors: Record<string, string> = {};
    if (!title.trim()) nextErrors.title = "Escribe el nombre de la actividad.";
    if (
      parsedDate &&
      dateKey(parsedDate) < dateKey(new Date()) &&
      dateKey(parsedDate) !== activity?.date
    )
      nextErrors.date = "Elige una fecha de hoy en adelante.";
    if (!parsedDate) nextErrors.date = "Escribe una fecha válida: DD/MM/AAAA.";
    if (!savedTime) nextErrors.time = "Selecciona una hora válida con AM o PM.";
    setErrors(nextErrors);
    if (Object.keys(nextErrors).length || !parsedDate || !savedTime) return;
    savingRef.current = true;
    setSaving(true);
    try {
      const data = {
        title: title.trim(),
        date: dateKey(parsedDate),
        time: savedTime,
        reminder,
        recurrence,
        list,
      };
      if (activity) await updateActivity(activity.id, data);
      else {
        creationId.current ??= randomUUID();
        await addActivity(data, creationId.current);
      }
      close();
    } catch {
      setErrors({
        save: "No se pudo guardar la actividad. Inténtalo de nuevo.",
      });
    } finally {
      savingRef.current = false;
      setSaving(false);
    }
  }

  async function remove() {
    if (!activity || !confirmDelete || savingRef.current || !ready) return;
    savingRef.current = true;
    setDeleting(true);
    heavyClick();
    try {
      await deleteActivity(activity.id);
      close();
    } catch {
      setConfirmDelete(false);
      setErrors({
        save: "No se pudo eliminar la actividad. Inténtalo de nuevo.",
      });
    } finally {
      savingRef.current = false;
      setDeleting(false);
    }
  }

  function errorText(key: string) {
    return errors[key] ? (
      <Text accessibilityRole="alert" style={{ color: colors.text }}>
        {errors[key]}
      </Text>
    ) : null;
  }

  return (
    <SafeAreaView
      style={[styles.screen, { backgroundColor: colors.background }]}
    >
      <StatusBar barStyle={darkMode ? "light-content" : "dark-content"} />
      <KeyboardAvoidingView
        style={styles.screen}
        behavior={Platform.OS === "ios" ? "padding" : "height"}
      >
        <View style={styles.header}>
          <Pressable
            disabled={busy}
            accessibilityRole="button"
            accessibilityLabel="Volver"
            onPress={close}
            style={[styles.back, { backgroundColor: colors.surface }]}
          >
            <Ionicons name="arrow-back" size={24} color={colors.text} />
          </Pressable>
          <Text
            accessibilityRole="header"
            style={[styles.title, { color: colors.text }]}
          >
            {editing ? "Editar actividad" : "Nueva actividad"}
          </Text>
          {editing && (
            <Pressable
              disabled={busy || !ready}
              accessibilityRole="button"
              accessibilityLabel="Eliminar actividad"
              onPress={() => setConfirmDelete(true)}
              style={[
                styles.back,
                { backgroundColor: colors.surface, opacity: busy ? 0.6 : 1 },
              ]}
            >
              <Ionicons name="trash-outline" size={24} color={danger} />
            </Pressable>
          )}
        </View>
        <ScrollView
          contentContainerStyle={styles.content}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          <View style={styles.field}>
            <Text style={[styles.label, { color: colors.text }]}>
              Actividad
            </Text>
            <TextInput
              accessibilityLabel="Actividad"
              placeholder="¿Qué vas a hacer?"
              placeholderTextColor={colors.secondaryText}
              selectionColor={accent}
              keyboardAppearance={darkMode ? "dark" : "light"}
              style={fieldStyle}
              value={title}
              onChangeText={setTitle}
              maxLength={120}
              editable={!busy}
            />
            {errorText("title")}
          </View>

          <View style={styles.field}>
            <View style={styles.field}>
              <Text style={[styles.label, { color: colors.text }]}>Fecha</Text>
              <ActivityDateField
                value={date}
                onChange={setDate}
                disabled={busy}
              />
              {errorText("date")}
            </View>
            <View style={styles.field}>
              <Text style={[styles.label, { color: colors.text }]}>Hora</Text>
              <ActivityTimeField
                value={time}
                onChange={setTime}
                disabled={busy}
              />
              {errorText("time")}
            </View>
          </View>

          <View style={styles.field}>
            <Text style={[styles.label, { color: colors.text }]}>
              Recordatorio
            </Text>
            <Pressable
              disabled={busy}
              accessibilityRole="button"
              accessibilityLabel={`Recordatorio: ${reminder}`}
              accessibilityState={{ expanded: showReminders }}
              onPress={() => {
                softTick();
                setShowReminders(!showReminders);
              }}
              style={[...fieldStyle, styles.reminder]}
            >
              <Ionicons name="notifications-outline" size={21} color={accent} />
              <Text style={[styles.flex, { color: colors.text }]}>
                {reminder}
              </Text>
              <Ionicons
                name={showReminders ? "chevron-up" : "chevron-down"}
                size={18}
                color={colors.secondaryText}
              />
            </Pressable>
            {showReminders && (
              <Options
                options={REMINDERS}
                selected={reminder}
                disabled={busy}
                onSelect={(value) => {
                  setReminder(value);
                  setShowReminders(false);
                }}
              />
            )}
          </View>

          <View style={styles.field}>
            <Text style={[styles.label, { color: colors.text }]}>
              Recurrencia
            </Text>
            <Options
              options={RECURRENCES}
              selected={recurrence}
              onSelect={setRecurrence}
              disabled={busy}
            />
          </View>

          <View style={styles.field}>
            <Text style={[styles.label, { color: colors.text }]}>Lista</Text>
            <Options
              options={LISTS}
              selected={list}
              onSelect={setList}
              disabled={busy}
            />
          </View>

          {errorText("save")}
          {loadError && (
            <Text accessibilityRole="alert" style={{ color: colors.text }}>
              {loadError}
            </Text>
          )}
          <Pressable
            disabled={busy || !ready}
            accessibilityRole="button"
            accessibilityState={{ disabled: busy || !ready }}
            onPress={save}
            style={[
              styles.save,
              {
                backgroundColor: colors.forest,
                opacity: busy || !ready ? 0.6 : 1,
              },
            ]}
          >
            {saving ? (
              <ActivityIndicator color="#FFFFFF" />
            ) : (
              <Ionicons name="checkmark" size={22} color="#FFFFFF" />
            )}
            <Text style={styles.saveText}>
              {saving
                ? "Guardando…"
                : editing
                  ? "Guardar cambios"
                  : "Guardar actividad"}
            </Text>
          </Pressable>
        </ScrollView>
      </KeyboardAvoidingView>
      <Modal
        visible={confirmDelete}
        transparent
        animationType="fade"
        onRequestClose={() => {
          if (!savingRef.current) setConfirmDelete(false);
        }}
      >
        <View style={styles.overlay}>
          <View
            accessibilityViewIsModal
            aria-modal
            style={[
              styles.dialog,
              { backgroundColor: colors.surface, borderColor: colors.border },
            ]}
          >
            <Text
              accessibilityRole="header"
              style={[styles.dialogTitle, { color: colors.text }]}
            >
              ¿Eliminar actividad?
            </Text>
            <Text style={{ color: colors.text, lineHeight: 22 }}>
              Mantenga presionado para borrar «{activity?.title}»
            </Text>
            <View style={styles.dialogActions}>
              <Pressable
                disabled={busy}
                accessibilityRole="button"
                onPress={() => setConfirmDelete(false)}
                style={styles.dialogButton}
              >
                <Text style={{ color: colors.text, fontWeight: "600" }}>
                  Cancelar
                </Text>
              </Pressable>
              <Pressable
                disabled={busy || !ready}
                accessibilityRole="button"
                accessibilityLabel="Confirmar eliminación"
                accessibilityHint="Mantén presionado para eliminar la actividad"
                delayLongPress={500}
                onLongPress={remove}
                style={[
                  styles.dialogButton,
                  { backgroundColor: "#C62828", borderRadius: 12 },
                ]}
              >
                {deleting ? (
                  <ActivityIndicator color="#FFFFFF" />
                ) : (
                  <Text style={{ color: "#FFFFFF", fontWeight: "700" }}>
                    Eliminar actividad
                  </Text>
                )}
              </Pressable>
            </View>
          </View>
        </View>
      </Modal>
    </SafeAreaView>
  );
}

function Options<T extends string>({
  options,
  selected,
  onSelect,
  disabled,
}: {
  options: readonly T[];
  selected: T;
  onSelect: (value: T) => void;
  disabled: boolean;
}) {
  const { colors, darkMode } = useAppTheme();
  const accent = darkMode ? colors.grass : colors.forest;
  return (
    <View accessibilityRole="radiogroup" style={styles.options}>
      {options.map((option) => {
        const active = option === selected;
        return (
          <Pressable
            key={option}
            disabled={disabled}
            accessibilityRole="radio"
            accessibilityState={{ checked: active, disabled }}
            onPress={() => {
              softTick();
              onSelect(option);
            }}
            style={[
              styles.option,
              {
                backgroundColor: active ? colors.forest : colors.surface,
                borderColor: active ? accent : colors.border,
              },
            ]}
          >
            <Ionicons
              name={active ? "radio-button-on" : "radio-button-off"}
              size={18}
              color={active ? "#FFFFFF" : colors.secondaryText}
            />
            <Text
              style={{ color: active ? "#FFFFFF" : colors.text, flexShrink: 1 }}
            >
              {option}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  header: {
    flexDirection: "row",
    alignItems: "center",
    gap: 14,
    paddingHorizontal: 20,
    paddingVertical: 16,
  },
  back: {
    minWidth: 44,
    minHeight: 44,
    borderRadius: 14,
    justifyContent: "center",
    alignItems: "center",
  },
  title: { fontSize: 26, fontWeight: "bold", flex: 1 },
  overlay: {
    flex: 1,
    backgroundColor: "rgba(0, 0, 0, 0.5)",
    padding: 24,
    alignItems: "center",
    justifyContent: "center",
  },
  dialog: {
    width: "100%",
    maxWidth: 440,
    borderRadius: 20,
    borderWidth: 1,
    padding: 24,
    gap: 18,
  },
  dialogTitle: { fontSize: 22, fontWeight: "700" },
  dialogActions: {
    flexDirection: "row",
    flexWrap: "wrap",
    justifyContent: "flex-end",
    gap: 12,
  },
  dialogButton: {
    minHeight: 48,
    paddingHorizontal: 16,
    alignItems: "center",
    justifyContent: "center",
  },
  content: {
    padding: 20,
    paddingBottom: 32,
    gap: 24,
    width: "100%",
    maxWidth: 640,
    alignSelf: "center",
  },
  field: { gap: 10 },
  label: { fontSize: 15, fontWeight: "600" },
  input: {
    borderWidth: 1,
    borderRadius: 14,
    paddingHorizontal: 14,
    paddingVertical: 14,
    fontSize: 16,
    minHeight: 52,
  },
  row: { flexDirection: "row", flexWrap: "wrap", gap: 16 },
  flex: { flex: 1, minWidth: 100 },
  reminder: { flexDirection: "row", alignItems: "center", gap: 10 },
  options: { flexDirection: "row", flexWrap: "wrap", gap: 10 },
  option: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    paddingHorizontal: 14,
    paddingVertical: 12,
    minHeight: 44,
    borderWidth: 1,
    borderRadius: 14,
  },
  save: {
    flexDirection: "row",
    gap: 10,
    justifyContent: "center",
    alignItems: "center",
    minHeight: 54,
    borderRadius: 16,
  },
  saveText: { color: "#FFFFFF", fontSize: 16, fontWeight: "700" },
});
