import { authenticatedRequest } from "./api";
import type { BoardNote } from "@/utils/board";
export type NoteBoard = { id: string; name: string; notes: BoardNote[] };
export type BoardSnapshot = { revision: number; notes: BoardNote[]; boards?: NoteBoard[] };
export function loadBoard(signal?: AbortSignal) {
  return authenticatedRequest<BoardSnapshot>("/api/tablero/", { signal });
}
export function saveBoard(notes: BoardNote[], revision: number, operationId: string) {
  return authenticatedRequest<BoardSnapshot>("/api/tablero/", {
    method: "PUT", body: JSON.stringify({ notes, revision, operation_id: operationId }),
  });
}
