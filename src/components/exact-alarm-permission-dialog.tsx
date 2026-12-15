import { exactAlarmPermissionStatus, openExactAlarmSettings } from "@/services/reminders";
import PermissionDialog from "./permission-dialog";

export default function ExactAlarmPermissionDialog(props: { onClose: () => void; onGranted: () => void }) {
  return <PermissionDialog {...props} kind="exactAlarms" status={exactAlarmPermissionStatus} openSettings={openExactAlarmSettings} />;
}
