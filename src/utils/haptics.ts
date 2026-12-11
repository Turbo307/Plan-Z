import * as Haptics from "expo-haptics";
import { Platform } from "react-native";

// La respuesta háptica es opcional: la falta de hardware compatible no debe interrumpir la navegación.
export function heavyClick() {
  void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Heavy).catch(() => undefined);
}

export function selectionTick() {
  void Haptics.selectionAsync().catch(() => undefined);
}

export function warningFeedback() {
  void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning).catch(() => undefined);
}

export function lightClick() {
  void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => undefined);
}

export function softTick() {
  const feedback = Platform.OS === "android"
    ? Haptics.performAndroidHapticsAsync(Haptics.AndroidHaptics.Segment_Frequent_Tick)
    : Haptics.selectionAsync();
  void feedback.catch(() => undefined);
}
