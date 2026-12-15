import { Ionicons } from "@expo/vector-icons";
import { useEffect, useState } from "react";
import { Animated, StyleSheet, View } from "react-native";
import { useAppTheme } from "@/contexts/app-theme";
import { useOnline } from "@/contexts/online";
import { useSync } from "@/contexts/sync";

export default function ConnectionCloud() {
  const { colors } = useAppTheme();
  const { available } = useOnline();
  const { syncing } = useSync();
  const animating = available && syncing;
  const [fade] = useState(() => new Animated.Value(0));
  useEffect(() => {
    fade.setValue(0);
    if (!animating) return;
    const animation = Animated.loop(Animated.sequence([
      Animated.timing(fade, { toValue: 1, duration: 650, useNativeDriver: true, isInteraction: false }),
      Animated.timing(fade, { toValue: 0, duration: 650, useNativeDriver: true, isInteraction: false }),
    ]));
    animation.start();
    return () => animation.stop();
  }, [animating, fade]);
  return <View accessible accessibilityRole="image"
    accessibilityLabel={!available ? "Sin conexión" : animating ? "Sincronizando" : "Conectado"}
    style={styles.container}>
    <Ionicons name="cloud" size={25} color={animating || !available ? colors.wood : colors.green} />
    {animating && <Animated.View style={[StyleSheet.absoluteFill, styles.overlay, { opacity: fade }]}>
      <Ionicons name="cloud" size={25} color={colors.green} />
    </Animated.View>}
  </View>;
}
const styles = StyleSheet.create({
  container: { marginLeft: 12, paddingVertical: 5, alignSelf: "flex-start" },
  overlay: { justifyContent: "center" },
});
