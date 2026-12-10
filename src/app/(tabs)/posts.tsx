import NoteBoard from "@/components/note-board";
import { useSesion } from "@/contexts/sesion";
import { BASE_URL } from "@/services/api";
import { accountKey } from "@/utils/account";

export default function BoardScreen() {
  const { usuario } = useSesion();
  if (!usuario || !BASE_URL) return null;
  const owner = accountKey(BASE_URL, usuario.id);
  return <NoteBoard key={owner} owner={owner} />;
}
