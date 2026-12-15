import { useOnline } from "@/contexts/online";
import { useSync } from "@/contexts/sync";
import { loadBoard, type BoardSnapshot } from "@/services/board";
import { cacheRemoteBoard, changeLocalBoard, readLocalBoard, subscribeLocalData, updateLocalBoard } from "@/services/local-repository";
import { boardsIn } from "@/utils/board-collection";
import type { BoardNote } from "@/utils/board";
import { useCallback, useEffect, useRef, useState } from "react";

export function useBoard(owner: string, boardId = "general") {
  const { available, revision } = useOnline();
  const { revision: syncRevision, retry: retrySync } = useSync();
  const [snapshot, setSnapshot] = useState<BoardSnapshot | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const busy = useRef(false);
  const readVersion = useRef(0);
  const mounted = useRef(true);
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    mounted.current = true;
    const read = () => {
      if (busy.current) return;
      const version = ++readVersion.current;
      void readLocalBoard(owner).then(data => {
        if (mounted.current && version === readVersion.current) setSnapshot(data ?? { revision: 0, notes: [] });
      }).catch(() => { if (mounted.current) setError("No se pudieron leer tus notas del dispositivo."); });
    };
    read();
    const unsubscribe = subscribeLocalData(read);
    return () => { mounted.current = false; unsubscribe(); };
  }, [owner, attempt]);
  useEffect(() => {
    if (!available) return;
    const controller = new AbortController();
    void loadBoard(controller.signal).then(async data => {
      if (!controller.signal.aborted) await cacheRemoteBoard(owner, data);
    }).catch(() => { /* Keep local notes on a network failure. */ });
    return () => { controller.abort(); };
  }, [owner, available, revision, syncRevision, attempt]);
  const mutate = useCallback(async (action: () => Promise<void>) => {
    if (busy.current) return false;
    ++readVersion.current;
    busy.current = true; setSaving(true); setError(null);
    try {
      await action();
      const saved = await readLocalBoard(owner);
      if (mounted.current) setSnapshot(saved);
      return true;
    }
    catch (error) { if (mounted.current) setError(error instanceof Error ? error.message : "No se pudo guardar el tablero."); return false; }
    finally { busy.current = false; if (mounted.current) setSaving(false); }
  }, [owner]);
  const update = useCallback((transform: (previous: BoardNote[]) => BoardNote[]) =>
    mutate(() => updateLocalBoard(owner, transform, boardId)), [mutate, owner, boardId]);
  const change = useCallback((kind: "board_create" | "board_rename" | "board_delete", id: string, name?: string) =>
    mutate(() => changeLocalBoard(owner, kind, id, name)), [mutate, owner]);
  const boards = boardsIn(snapshot);
  return { boards, change, notes: boards.find(board => board.id === boardId)?.notes ?? [], ready: snapshot !== null, error, saving, update,
    retry: () => { setError(null); setAttempt(value => value + 1); retrySync(); } };
}
