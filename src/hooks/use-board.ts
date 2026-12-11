import { useOnline } from "@/contexts/online";
import { ApiError } from "@/services/api";
import { loadBoard, saveBoard, type BoardSnapshot } from "@/services/board";
import type { BoardNote } from "@/utils/board";
import { randomUUID } from "expo-crypto";
import { useFocusEffect } from "expo-router";
import { useCallback, useEffect, useRef, useState } from "react";

export function useBoard(owner: string) {
  const { available, revision } = useOnline();
  const [snapshot, setSnapshot] = useState<
    (BoardSnapshot & { key: string }) | null
  >(null);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const current = useRef<BoardSnapshot | null>(null);
  const busy = useRef(false);
  const requestVersion = useRef(0);
  const mounted = useRef(true);
  const [attempt, setAttempt] = useState(0);
  const key = JSON.stringify([owner, revision, attempt]);
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);
  useFocusEffect(
    useCallback(() => {
      if (!available || busy.current) return;
      const controller = new AbortController();
      const version = ++requestVersion.current;
      loadBoard(controller.signal)
        .then((data) => {
          if (
            mounted.current &&
            !controller.signal.aborted &&
            version === requestVersion.current
          ) {
            current.current = data;
            setSnapshot({ ...data, key });
          }
        })
        .catch(() => {
          if (mounted.current && !controller.signal.aborted)
            setError(
              "No se pudieron cargar tus notas puedes intentar de nuevo",
            );
        });
      return () => {
        controller.abort();
      };
    }, [key, available]),
  );
  const update = useCallback(
    async (transform: (previous: BoardNote[]) => BoardNote[]) => {
      if (!available || !current.current || busy.current) return false;
      const before = current.current;
      const notes = transform(before.notes);
      if (notes === before.notes) return true;
      busy.current = true;
      setSaving(true);
      setError(null);
      ++requestVersion.current;
      try {
        const saved = await saveBoard(notes, before.revision, randomUUID());
        if (!mounted.current) return false;
        current.current = saved;
        setSnapshot({ ...saved, key });
        return true;
      } catch (err) {
        if (!mounted.current) return false;
        if (err instanceof ApiError && err.status === 409) {
          try {
            const latest = await loadBoard();
            if (mounted.current) {
              current.current = latest;
              setSnapshot({ ...latest, key });
            }
          } catch {
            /* El siguiente reintento explícito vuelve a cargar el estado del servidor */
          }
          if (mounted.current)
            setError(
              "El tablero cambió en otro dispositivo. Se recargó; revisa tus cambios antes de guardar.",
            );
        } else
          setError(
            "No se pudo confirmar el cambio. Recarga el tablero antes de volver a intentarlo.",
          );
        return false;
      } finally {
        busy.current = false;
        if (mounted.current) setSaving(false);
      }
    },
    [available, key],
  );
  const ready = available && snapshot !== null;
  return {
    notes: ready ? snapshot.notes : [],
    ready,
    error,
    saving,
    update,
    retry: () => {
      setError(null);
      setAttempt((value) => value + 1);
    },
  };
}
