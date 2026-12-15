import type { BoardSnapshot, NoteBoard } from "@/services/board";

export function boardsIn(snapshot: BoardSnapshot | null): NoteBoard[] {
  return snapshot?.boards ?? [{ id: "general", name: "General", notes: snapshot?.notes ?? [] }];
}
export function withBoards(snapshot: BoardSnapshot, boards: NoteBoard[]): BoardSnapshot {
  return { ...snapshot, boards, notes: boards.find(board => board.id === "general")?.notes ?? [] };
}
export function isBoardOperation(operation: { kind: string }) {
  return operation.kind === "board" || operation.kind.startsWith("board_");
}
