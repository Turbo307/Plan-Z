import { comprobarServidor } from "@/services/api";
import {
  reportConnection,
  subscribeConnection,
} from "@/services/connection-state";
import { useNetworkState } from "expo-network";
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
  type PropsWithChildren,
} from "react";
import { AppState } from "react-native";

const OnlineContext = createContext({ available: false, revision: 0 });

export function OnlineProvider({ children }: PropsWithChildren) {
  const network = useNetworkState();
  const [available, setAvailable] = useState(false);
  const [revision, setRevision] = useState(0);
  const inFlight = useRef<Promise<void> | null>(null);
  const mounted = useRef(true);
  const reachable = useRef(false);
  const generation = useRef(0);
  const pendingCheck = useRef(false);
  const networkKnown = typeof network.isConnected === "boolean";
  const networkDown =
    network.isConnected === false || network.isInternetReachable === false;
  const down = useRef(!networkKnown || networkDown);
  const usable = available && !networkDown;

  const check = useCallback(function checkConnection() {
    if (down.current) return;
    if (inFlight.current) {
      pendingCheck.current = true;
      return;
    }
    pendingCheck.current = false;
    const version = generation.current;
    const task = comprobarServidor()
      .then(() => {
        if (!mounted.current || down.current || version !== generation.current)
          return;
        if (!reachable.current) setRevision((value) => value + 1);
        reachable.current = true;
        setAvailable(true);
      })
      .catch(() => {
        if (mounted.current && version === generation.current) {
          reachable.current = false;
          setAvailable(false);
        }
      })
      .finally(() => {
        inFlight.current = null;
        if (!mounted.current) return;
        if (pendingCheck.current && !down.current) {
          pendingCheck.current = false;
          checkConnection();
        }
      });
    inFlight.current = task;
  }, []);

  useEffect(() => {
    mounted.current = true;
    const unsubscribe = subscribeConnection((ok) => {
      // Solo una comprobación de estado confirma que volvió el servidor.
      if (!ok) {
        ++generation.current;
        reachable.current = false;
        setAvailable(false);
      }
    });
    const subscription = AppState.addEventListener("change", (state) => {
      if (state === "active") {
        ++generation.current;
        reachable.current = false;
        setAvailable(false);
        check();
      }
    });
    const timer = setInterval(() => {
      if (AppState.currentState === "active") check();
    }, 15_000);
    return () => {
      mounted.current = false;
      unsubscribe();
      subscription.remove();
      clearInterval(timer);
    };
  }, [check]);

  useEffect(() => {
    down.current = !networkKnown || networkDown;
    if (!networkKnown) return;
    if (networkDown) {
      reportConnection(false);
    } else check();
  }, [networkKnown, networkDown, check]);

  return (
    <OnlineContext.Provider value={{ available: usable, revision }}>
      {children}
    </OnlineContext.Provider>
  );
}

export function useOnline() {
  return useContext(OnlineContext);
}
