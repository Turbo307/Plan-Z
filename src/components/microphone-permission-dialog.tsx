import PermissionDialog from "./permission-dialog";
import { getActivitySpeechModule } from "@/services/activity-speech";

export async function microphonePermissionStatus(request = false) {
  const module = await getActivitySpeechModule();
  if (!module) throw new Error("El reconocimiento de voz no está disponible.");
  const permission = request
    ? await module.requestMicrophonePermissionsAsync()
    : await module.getMicrophonePermissionsAsync();
  return { allowed: permission.granted, canAskAgain: permission.canAskAgain };
}

export default function MicrophonePermissionDialog(props: { onClose: () => void; onGranted: () => void }) {
  return <PermissionDialog {...props} kind="microphone" status={microphonePermissionStatus} />;
}
