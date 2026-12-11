import { createContext, useContext, useState, type PropsWithChildren } from "react";
import { useSafeAreaInsets } from "react-native-safe-area-context";

export const FLOATING_ACTION = { size: 60, right: 22, gap: 20 };

// Altura inicial de la barra sin el área segura: borde + margen superior + botones + margen inferior.
const INITIAL_BAR_HEIGHT = 1 + 12 + 44 + 18;

const FloatingActionsContext = createContext({
  barContentHeight: INITIAL_BAR_HEIGHT,
  setBarContentHeight: (_height: number) => {},
});

export function FloatingActionsProvider({ children }: PropsWithChildren) {
  const [barContentHeight, setBarContentHeight] = useState(INITIAL_BAR_HEIGHT);
  return (
    <FloatingActionsContext.Provider value={{ barContentHeight, setBarContentHeight }}>
      {children}
    </FloatingActionsContext.Provider>
  );
}

export function useFloatingActions() {
  const { barContentHeight, setBarContentHeight } = useContext(FloatingActionsContext);
  const insets = useSafeAreaInsets();
  return {
    setBarContentHeight,
    right: FLOATING_ACTION.right + insets.right,
    bottomWithoutTabs: barContentHeight + insets.bottom + FLOATING_ACTION.gap,
  };
}
