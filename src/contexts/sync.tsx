import { createContext, useCallback, useContext, useEffect, useRef, useState, type PropsWithChildren } from "react";
import { BASE_URL, ApiError, authenticatedRequest } from "@/services/api";
import { acknowledgeOperation, pendingOperations, readSyncError, saveSyncError, subscribeLocalData, subscribePendingChanges } from "@/services/local-repository";
import type { BoardSnapshot } from "@/services/board";
import { accountKey } from "@/utils/account";
import { useSesion } from "./sesion";
import { useOnline } from "./online";

const SyncContext = createContext({ syncing: false, pending: 0, error: null as string | null, revision: 0, retry: () => {} });

export function SyncProvider({ children }: PropsWithChildren) {
  const { usuario, sesion } = useSesion();
  const { available, revision: connectionRevision } = useOnline();
  const owner = usuario && sesion && BASE_URL ? accountKey(BASE_URL, usuario.id) : null;
  return <AccountSyncProvider key={owner ?? "signed-out"} owner={owner} available={available} connectionRevision={connectionRevision}>{children}</AccountSyncProvider>;
}

function AccountSyncProvider({ children, owner, available, connectionRevision }: PropsWithChildren<{ owner: string | null; available: boolean; connectionRevision: number }>) {
  const [syncing, setSyncing] = useState(false);
  const [pending, setPending] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [revision, setRevision] = useState(0);
  const [attempt, setAttempt] = useState(0);
  const serial = useRef<Promise<unknown>>(Promise.resolve());
  const retry = useCallback(() => setAttempt(value => value + 1), []);
  useEffect(() => {
    if (!owner) return;
    let active = true;
    const refresh = () => {
      void Promise.all([pendingOperations(owner), readSyncError(owner)]).then(([ops, message]) => {
        if (active) { setPending(ops.length); setError(message); }
      }).catch(() => { if (active) setError("No se pudo abrir el guardado local."); });
    };
    refresh();
    const unsubscribe = subscribeLocalData(refresh);
    return () => { active = false; unsubscribe(); };
  }, [owner]);
  useEffect(() => {
    if (!owner || !available) return;
    let active = true;
    const run = () => {
      serial.current = serial.current.catch(() => undefined).then(async () => {
        if (!active) return;
        let changed = false;
        try {
          while (active) {
            const operation = (await pendingOperations(owner))[0];
            if (!operation || !active) break;
            setSyncing(true);
            const result = await authenticatedRequest<{ board?: BoardSnapshot }>("/api/sync/", {
              method: "POST", body: JSON.stringify(operation),
            });
            // SessionClient rejects responses from a different login. Local
            // acknowledgement remains scoped to the original owner.
            if (!active) break;
            await acknowledgeOperation(owner, operation, result.board);
            changed = true;
          }
          if (active && changed) {
            await saveSyncError(owner, null);
            setRevision(value => value + 1);
          }
        } catch (err) {
          if (active) {
            const message = err instanceof ApiError && err.status === 404
              ? "Tus cambios están guardados aquí. Actualiza el backend para sincronizarlos."
              : err instanceof ApiError && err.status < 500
                ? `Hay un cambio pendiente que el servidor no aceptó: ${err.message}`
                : "Tus cambios están guardados aquí. Se enviarán cuando vuelva la conexión.";
            await saveSyncError(owner, message);
          }
        } finally { if (active) setSyncing(false); }
      }).catch(() => { if (active) setError("No se pudo actualizar el guardado local."); });
    };
    run();
    const unsubscribe = subscribePendingChanges(run);
    const timer = setInterval(run, 30_000);
    return () => { active = false; unsubscribe(); clearInterval(timer); setSyncing(false); };
  }, [owner, available, connectionRevision, attempt]);
  return <SyncContext.Provider value={{ syncing, pending, error, revision, retry }}>{children}</SyncContext.Provider>;
}
export function useSync() { return useContext(SyncContext); }
