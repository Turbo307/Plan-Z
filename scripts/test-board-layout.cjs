const { test } = require("node:test");
const assert = require("node:assert/strict");
const load = require("./helpers/load-typescript.cjs")({});
const { noteLayout, notePosition } = load("src/utils/board.ts");

test("notes can stay below the viewport without changing the size of other notes", () => {
  const viewport = { width: 360, height: 500 };
  const layout = noteLayout(viewport, 44, 120);
  const existing = notePosition({ x: 0.1, y: 0.5 }, viewport, layout);
  const lower = notePosition({ x: 0.1, y: 3 }, viewport, layout);
  assert.equal(lower.y, 1500);
  assert.deepEqual(notePosition({ x: 0.1, y: 0.5 }, viewport, layout), existing);
  assert.equal(layout.height, 168);
});

test("notes still respect the top and horizontal edges", () => {
  const viewport = { width: 360, height: 500 };
  const layout = noteLayout(viewport, 44, 120);
  assert.deepEqual(notePosition({ x: -1, y: -1 }, viewport, layout), { x: 10, y: 10 });
  assert.equal(notePosition({ x: 2, y: 2 }, viewport, layout).x, layout.maxX);
});
