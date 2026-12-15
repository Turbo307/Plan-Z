export const NOTE_COLORS = {
  negro: { background: "#25282C", text: "#FFFFFF" },
  azul: { background: "#2559A6", text: "#FFFFFF" },
  verde: { background: "#296044", text: "#FFFFFF" },
  gris: { background: "#DFE2E6", text: "#25282C" },
  rojo: { background: "#A83236", text: "#FFFFFF" },
  amarillo: { background: "#F4D56E", text: "#302911" },
} as const;

export type NoteColor = keyof typeof NOTE_COLORS;
export type NoteItem = { id: string; text: string; completed: boolean };
export type BoardNote = {
  id: string;
  title: string;
  color: NoteColor;
  items: NoteItem[];
  // Posición de la esquina superior izquierda respecto al tablero, independiente de la altura de la nota.
  x: number;
  y: number;
};
export type NoteContent = Pick<BoardNote, "title" | "items" | "color">;
export type BoardSize = { width: number; height: number };

export function randomNoteColor(): NoteColor {
  const colors = Object.keys(NOTE_COLORS) as NoteColor[];
  return colors[Math.floor(Math.random() * colors.length)];
}

export function clamp(value: number, maximum = 1): number {
  return Math.max(0, Math.min(value, Math.max(0, maximum)));
}

export function noteLayout(board: BoardSize, headerHeight: number, contentHeight: number) {
  const inset = 10;
  const width = Math.max(0, Math.min(150, board.width - inset * 2));
  const maxHeight = Math.max(0, board.height - inset * 2);
  const bodyHeight = Math.min(contentHeight, Math.max(0, maxHeight - headerHeight - 4));
  const height = Math.min(maxHeight, headerHeight + bodyHeight + 4);
  return {
    width, height, bodyHeight, inset,
    maxX: Math.max(inset, board.width - width - inset),
    maxY: Math.max(inset, board.height - height - inset),
  };
}

export function notePosition(note: Pick<BoardNote, "x" | "y">, board: BoardSize, layout: ReturnType<typeof noteLayout>) {
  return {
    x: Math.max(layout.inset, clamp(note.x * board.width, layout.maxX)),
    // La altura visible es una unidad estable; el lienzo puede seguir creciendo.
    y: Math.max(layout.inset, note.y * board.height),
  };
}
