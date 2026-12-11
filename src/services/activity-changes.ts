export type ActivityChange = { id: string; date?: string };
const listeners = new Set<(change: ActivityChange) => void>();
export function reportActivityChange(change: ActivityChange) {
  listeners.forEach(listener => listener(change));
}
export function subscribeActivityChanges(listener: (change: ActivityChange) => void) {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}
