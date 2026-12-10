type Listener = (reachable: boolean) => void;
const listeners = new Set<Listener>();
export function reportConnection(reachable: boolean) { listeners.forEach((listener) => listener(reachable)); }
export function subscribeConnection(listener: Listener) {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}
