const { test } = require("node:test");
const assert = require("node:assert/strict");
const load = require("./helpers/load-typescript.cjs")({});
const { formatApiError } = load("src/utils/api-error.ts");

test("nested validation errors keep their field and note index", () => {
  assert.equal(formatApiError({ notes: [{}, { y: ["Debe ser menor o igual a 1."] }] }, 400),
    "notes[1].y: Debe ser menor o igual a 1.");
});
test("empty errors fall back to HTTP status", () => {
  assert.equal(formatApiError(null, 403), "Error HTTP 403");
  assert.equal(formatApiError({ detail: "Sin permiso" }, 403), "detail: Sin permiso");
});
