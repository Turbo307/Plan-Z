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
import { AppState, Modal, Pressable, Text, View } from "react-native";
import { useAppTheme } from "./app-theme";

const OnlineContext = createContext({ available: false, revision: 0 });

export function OnlineProvider({ children }: PropsWithChildren) {
  const network = useNetworkState();
  const { colors } = useAppTheme();
  const [available, setAvailable] = useState(false);
  const [checking, setChecking] = useState(true);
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
  const busy = !networkKnown || checking;

  const check = useCallback(function checkConnection() {
    if (down.current) return;
    if (inFlight.current) {
      pendingCheck.current = true;
      return;
    }
    pendingCheck.current = false;
    const version = generation.current;
    setChecking(true);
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
        } else setChecking(false);
      });
    inFlight.current = task;
  }, []);

  useEffect(() => {
    mounted.current = true;
    const unsubscribe = subscribeConnection((ok) => {
      // solo una comprobación de estado puede desbloquear la app
      if (!ok) {
        ++generation.current;
        reachable.current = false;
        setAvailable(false);
        if (!inFlight.current) setChecking(false);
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
      <View
        style={{ flex: 1 }}
        pointerEvents={usable ? "auto" : "none"}
        accessibilityElementsHidden={!usable}
        importantForAccessibility={usable ? "auto" : "no-hide-descendants"}
      >
        {children}
      </View>
      <Modal
        visible={!usable && !busy}
        animationType="fade"
        onRequestClose={() => {}}
      >
        <View
          style={{
            flex: 1,
            backgroundColor: colors.background,
            padding: 28,
            gap: 20,
            justifyContent: "center",
            alignItems: "center",
          }}
        >
          <Text
            accessibilityRole="header"
            style={{ color: colors.text, fontSize: 23, fontWeight: "700" }}
          >
            Conectando con el server
          </Text>
          <Text style={{ color: colors.text, textAlign: "center" }}>
            cargando shaders a Plan-Z xD
          </Text>
          <Pressable
            accessibilityRole="button"
            disabled={busy}
            onPress={check}
            style={{
              minHeight: 48,
              padding: 16,
              borderRadius: 12,
              backgroundColor: colors.forest,
            }}
          >
            <Text style={{ color: "white" }}>Reintentar</Text>
          </Pressable>
        </View>
      </Modal>
    </OnlineContext.Provider>
  );
}

export function useOnline() {
  return useContext(OnlineContext);
}
