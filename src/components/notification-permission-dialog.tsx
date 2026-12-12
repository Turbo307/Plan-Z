import PermissionDialog from "./permission-dialog";
import { reminderPermissionStatus } from "@/services/reminders";

export default function NotificationPermissionDialog(props: { onClose: () => void; onGranted: () => void }) {
  return <PermissionDialog {...props} kind="notifications" status={reminderPermissionStatus} />;
}
