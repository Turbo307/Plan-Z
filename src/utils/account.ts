export function accountKey(backend: string, userId: number): string {
  return JSON.stringify([backend.replace(/\/+$/, ""), userId]);
}
