export function formatApiError(data: unknown, status: number): string {
  function entries(value: unknown, path: string): string[] {
    if (Array.isArray(value)) {
      return value.flatMap((item, index) => entries(item,
        item !== null && typeof item === "object" ? `${path}[${index}]` : path));
    }
    if (value !== null && typeof value === "object") {
      return Object.entries(value).flatMap(([key, item]) =>
        entries(item, path ? `${path}.${key}` : key));
    }
    if (value === null || value === undefined || value === "") return [];
    return [path ? `${path}: ${String(value)}` : String(value)];
  }
  return entries(data, "").join("\n") || `Error HTTP ${status}`;
}
