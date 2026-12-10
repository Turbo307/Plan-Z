import { MaterialCommunityIcons } from "@expo/vector-icons";
import * as Haptics from "expo-haptics";
import { router } from "expo-router";
import { useState } from "react";
import {
  ActivityIndicator,
  Alert,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

import { useAppTheme } from "@/contexts/app-theme";
import { useSesion } from "@/contexts/sesion";
import { iniciarSesion } from "@/services/api";

export default function LoginScreen() {
  const { colors } = useAppTheme();
  const { iniciarSesion: guardarSesion } = useSesion();

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [cargando, setCargando] = useState(false);

  const login = async () => {
    if (!email.trim() || !password) {
      Alert.alert("Aviso", "Ingresa tu correo y contraseña");
      return;
    }

    setCargando(true);

    try {
      // solicita los tokens a Django
      const tokens = await iniciarSesion({
        email: email.trim(),
        password,
      });

      // guarda los JWT en el dispositivo
      await guardarSesion(tokens);

      // La respuesta háptica no debe impedir un inicio de sesión exitoso.
      const feedback =
        Platform.OS === "android"
          ? Haptics.performAndroidHapticsAsync(Haptics.AndroidHaptics.Confirm)
          : Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      void feedback.catch(() => {});
    } catch (error) {
      Alert.alert(
        "Error al iniciar sesión",
        error instanceof Error ? error.message : "Ocurrió un error inesperado",
      );
    } finally {
      setCargando(false);
    }
  };

  return (
    <SafeAreaView
      style={[styles.container, { backgroundColor: colors.background }]}
    >
      <KeyboardAvoidingView
        style={styles.container}
        behavior={Platform.OS === "ios" ? "padding" : "height"}
      >
        <ScrollView
          contentContainerStyle={styles.content}
          keyboardShouldPersistTaps="handled"
        >
          <MaterialCommunityIcons
            name="fruit-citrus"
            size={80}
            color={colors.green}
          />

          <Text style={[styles.title, { color: colors.text }]}>PLAN-Z</Text>

          <TextInput
            style={[
              styles.input,
              {
                backgroundColor: colors.surface,
                color: colors.text,
                borderColor: colors.border,
              },
            ]}
            placeholder="Correo electrónico"
            placeholderTextColor={colors.secondaryText}
            value={email}
            onChangeText={setEmail}
            autoCapitalize="none"
            keyboardType="email-address"
            autoComplete="email"
            textContentType="emailAddress"
            accessibilityLabel="Correo electrónico"
            autoCorrect={false}
          />

          <TextInput
            style={[
              styles.input,
              {
                backgroundColor: colors.surface,
                color: colors.text,
                borderColor: colors.border,
              },
            ]}
            placeholder="Contraseña"
            placeholderTextColor={colors.secondaryText}
            value={password}
            onChangeText={setPassword}
            secureTextEntry
            autoCapitalize="none"
            autoCorrect={false}
          />

          <Pressable
            style={[styles.button, { backgroundColor: colors.forest }]}
            onPress={login}
            disabled={cargando}
          >
            {cargando ? (
              <ActivityIndicator color="#FFFFFF" />
            ) : (
              <Text style={styles.buttonText}>Iniciar sesión</Text>
            )}
          </Pressable>

          <Pressable onPress={() => router.push("/registro")}>
            <Text>¿Quieres una cuenta?</Text>
          </Pressable>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  content: {
    flexGrow: 1,
    justifyContent: "center",
    paddingVertical: 24,
    paddingHorizontal: 30,
    alignItems: "center",
    gap: 18,
  },
  title: {
    fontSize: 34,
    fontWeight: "bold",
    letterSpacing: 3,
  },
  subtitle: {
    fontSize: 15,
    textAlign: "center",
    marginBottom: 20,
  },
  input: {
    width: "100%",
    borderWidth: 1,
    borderRadius: 14,
    padding: 16,
    fontSize: 16,
  },
  button: {
    width: "100%",
    padding: 17,
    borderRadius: 14,
    alignItems: "center",
    marginTop: 10,
  },
  buttonText: {
    color: "#FFFFFF",
    fontSize: 16,
    fontWeight: "bold",
  },
});
