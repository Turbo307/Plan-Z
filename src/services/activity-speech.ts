import { requireOptionalNativeModule } from "expo";
import type { ExpoSpeechRecognitionModule } from "expo-speech-recognition";

export type ActivitySpeechModule = typeof ExpoSpeechRecognitionModule;

// Obtener directamente el módulo nativo instalado
// Una importación dinámica de JS puede esperar a
// metro durante el desarrollo antes de que se solicite el permiso del micrófono
// En Expo go se devuelve null para evitar que falle el formulario
export async function getActivitySpeechModule(): Promise<ActivitySpeechModule | null> {
  return requireOptionalNativeModule<ActivitySpeechModule>(
    "ExpoSpeechRecognition",
  );
}
