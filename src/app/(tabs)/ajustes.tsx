import { Ionicons } from "@expo/vector-icons";
import * as Haptics from "expo-haptics";
import { useFocusEffect } from "expo-router";
import { useCallback, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  Pressable,
  ScrollView,
  StatusBar,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

import { useAppTheme } from "@/contexts/app-theme";
import PermissionCards from "@/components/permission-cards";
import { useSesion } from "@/contexts/sesion";
import { obtenerPerfil, type Usuario } from "@/services/api";
import { RemoteLogoutError } from "@/services/session-client";

export default function AjustesScreen() {
  const { darkMode, setDarkMode, colors } = useAppTheme();
  const { cerrarSesion: finalizarSesion } = useSesion();

  const [usuario, setUsuario] = useState<Usuario | null>(null);
  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState("");

  function cambiarTema() {
    setDarkMode((actual) => !actual);
    void Haptics.selectionAsync().catch(() => {});
  }

  // Consultar el perfil al entrar a Ajustes
  const cargarPerfil = useCallback(async () => {
    setCargando(true);
    setError("");

    try {
      const perfil = await obtenerPerfil();

      // guardar datos recibidos
      setUsuario(perfil);
    } catch (err) {
      setUsuario(null);
      setError(
        err instanceof Error ? err.message : "No fue posible obtener el perfil",
      );
    } finally {
      setCargando(false);
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      cargarPerfil();
    }, [cargarPerfil]),
  );

  // eliminar tokens y regresar a Login
  const cerrarSesion = async () => {
    try {
      await finalizarSesion();
      setUsuario(null);
    } catch (err) {
      if (err instanceof RemoteLogoutError) {
        Alert.alert(
          "Sesión cerrada en este dispositivo",
          "No se pudo confirmar el cierre en el servidor. La credencial remota seguirá vigente hasta que venza o sea revocada.",
        );
      } else {
        setError(
          "No se pudo eliminar la sesión de este dispositivo. Intenta de nuevo.",
        );
      }
    }
  };

  return (
    <SafeAreaView
      edges={["top", "left", "right"]}
      style={[styles.container, { backgroundColor: colors.background }]}
    >
      <StatusBar barStyle={darkMode ? "light-content" : "dark-content"} />
      <ScrollView contentContainerStyle={styles.content}>
        <View style={styles.header}>
          <Ionicons name="settings-outline" size={28} color={colors.forest} />

          <Text style={[styles.title, { color: colors.text }]}>Ajustes</Text>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={
              darkMode ? "Activar modo claro" : "Activar modo oscuro"
            }
            onPress={cambiarTema}
            style={[styles.themeButton, { backgroundColor: colors.surface }]}
          >
            <Ionicons
              name={darkMode ? "sunny-outline" : "moon-outline"}
              size={23}
              color={colors.text}
            />
          </Pressable>
        </View>

        <Text style={[styles.subtitle, { color: colors.secondaryText }]}>
          Información de tu cuenta
        </Text>

        <View
          style={[
            styles.card,
            {
              backgroundColor: colors.surface,
              borderColor: colors.border,
            },
          ]}
        >
          <Ionicons
            name="person-circle-outline"
            size={65}
            color={colors.forest}
          />

          {cargando ? (
            <ActivityIndicator size="large" color={colors.forest} />
          ) : error ? (
            <Text style={{ color: colors.text }}>{error}</Text>
          ) : usuario ? (
            <View style={styles.userInfo}>
              <Text style={[styles.label, { color: colors.secondaryText }]}>
                Nombre
              </Text>
              <Text style={[styles.value, { color: colors.text }]}>
                {usuario.username}
              </Text>

              <Text style={[styles.label, { color: colors.secondaryText }]}>
                Correo electrónico
              </Text>
              <Text style={[styles.value, { color: colors.text }]}>
                {usuario.email}
              </Text>
            </View>
          ) : null}
        </View>

        <PermissionCards />

        <Pressable
          onPress={cerrarSesion}
          style={[
            styles.button,
            {
              backgroundColor: colors.surface,
              borderColor: colors.border,
            },
          ]}
        >
          <Ionicons name="log-out-outline" size={20} color={colors.text} />
          <Text style={[styles.buttonText, { color: colors.text }]}>
            Cerrar sesión
          </Text>
        </Pressable>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  content: {
    padding: 24,
    gap: 20,
  },
  header: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
  },
  title: {
    flex: 1,
    fontSize: 28,
    fontWeight: "bold",
  },
  themeButton: {
    padding: 12,
    borderRadius: 14,
  },
  subtitle: {
    fontSize: 15,
  },
  card: {
    borderWidth: 1,
    borderRadius: 20,
    padding: 24,
    alignItems: "center",
    gap: 16,
  },
  userInfo: {
    width: "100%",
    gap: 8,
  },
  label: {
    fontSize: 13,
    marginTop: 10,
  },
  value: {
    fontSize: 17,
    fontWeight: "600",
  },
  button: {
    padding: 16,
    borderRadius: 14,
    borderWidth: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 10,
  },
  buttonText: {
    color: "#FFFFFF",
    fontSize: 16,
    fontWeight: "bold",
  },
});
