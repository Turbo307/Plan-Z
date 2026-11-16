import { ActivitiesProvider } from "@/contexts/activities";
import { AppThemeProvider, useAppTheme } from "@/contexts/app-theme";
import { SesionProvider, useSesion } from "@/contexts/sesion";
import { Stack } from "expo-router";
import { ActivityIndicator, Pressable, Text, View } from "react-native";

function Navegacion() {
  const { sesion, cargando, error, reintentarSesion } = useSesion();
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
      <SesionProvider>
        <ActivitiesProvider>
          <Navegacion />
        </ActivitiesProvider>
      </SesionProvider>
    </AppThemeProvider>
  );
}
