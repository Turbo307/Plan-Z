import { ActivitiesProvider } from "@/contexts/activities";
import { AppThemeProvider, useAppTheme } from "@/contexts/app-theme";
import { SesionProvider, useSesion } from "@/contexts/sesion";
import { OnlineProvider } from "@/contexts/online";
import { RemindersProvider } from "@/contexts/reminders";
import { SyncProvider } from "@/contexts/sync";
import { Stack } from "expo-router";
import { FloatingActionsProvider } from "@/contexts/floating-actions";
import { ActivityIndicator, Pressable, Text, View } from "react-native";

function Navegacion() {
  const { sesion, cargando, error, reintentarSesion, volverAlLogin } = useSesion();
  const { colors } = useAppTheme();

  if (cargando || error) {
    return (
      <View
        style={{
          flex: 1,
          alignItems: "center",
          justifyContent: "center",
          backgroundColor: colors.background,
          padding: 24,
          gap: 16,
        }}
      >
        {cargando ? (
          <ActivityIndicator size="large" color={colors.forest} />
        ) : (
          <>
            <Text style={{ color: colors.text, textAlign: "center" }}>{error}</Text>
            <Pressable
              accessibilityRole="button"
              onPress={reintentarSesion}
              style={{ padding: 16, borderRadius: 14, backgroundColor: colors.forest }}
            >
              <Text style={{ color: "#FFFFFF" }}>Reintentar</Text>
            </Pressable>
            <Pressable
              accessibilityRole="button"
              onPress={() => { void volverAlLogin(); }}
              style={{ padding: 16 }}
            >
              <Text style={{ color: colors.text }}>Volver a iniciar sesión</Text>
            </Pressable>
          </>
        )}
      </View>
    );
  }

  return (
    <Stack screenOptions={{ headerShown: false }}>
      <Stack.Protected guard={!sesion}>
        <Stack.Screen name="login" />
        <Stack.Screen name="registro" />
      </Stack.Protected>
      <Stack.Protected guard={!!sesion}>
        <Stack.Screen name="(tabs)" />
        <Stack.Screen name="nueva-actividad" />
      </Stack.Protected>
    </Stack>
  );
}

export default function RootLayout() {
  return (
    <AppThemeProvider>
      <OnlineProvider>
        <SesionProvider>
          <SyncProvider>
            <RemindersProvider>
              <ActivitiesProvider>
                <FloatingActionsProvider>
                  <Navegacion />
                </FloatingActionsProvider>
              </ActivitiesProvider>
            </RemindersProvider>
          </SyncProvider>
        </SesionProvider>
      </OnlineProvider>
    </AppThemeProvider>
  );
}
