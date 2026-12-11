import { router } from "expo-router";
import type { PropsWithChildren } from "react";
import {
  Platform,
  Pressable,
  View,
  type StyleProp,
  type ViewStyle,
} from "react-native";

import { useActivities } from "@/contexts/activities";
import { heavyClick } from "@/utils/haptics";

type Props = PropsWithChildren<{
  activityId: string;
  title: string;
  style?: StyleProp<ViewStyle>;
}>;

/** Mantiene el gesto de edición separado de la casilla de verificación de finalización */
export default function ActivityEditTarget({
  activityId,
  title,
  style,
  children,
}: Props) {
  const { activities } = useActivities();
  if (!activities.some((activity) => activity.id === activityId))
    return <View style={style}>{children}</View>;
  const edit = () =>
    router.push({ pathname: "/nueva-actividad", params: { activityId } });
  return (
    <Pressable
      style={style}
      onLongPress={() => {
        heavyClick();
        edit();
      }}
      delayLongPress={500}
      onPress={Platform.OS === "web" ? edit : undefined}
      accessibilityRole="button"
      accessibilityLabel={`Editar actividad: ${title}`}
      accessibilityHint="Mantén presionado para editar la actividad"
      accessibilityActions={[{ name: "activate", label: "Editar actividad" }]}
      onAccessibilityAction={edit}
      onAccessibilityTap={edit}
    >
      {children}
    </Pressable>
  );
}
