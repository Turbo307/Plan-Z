const { test } = require("node:test");
const assert = require("node:assert/strict");
const loader = require("./helpers/load-typescript.cjs");

test("returning to Home or Calendar changes the visible range without forcing reload", () => {
  const ranges = [];
  let reloads = 0;
  let onFocus;
  const load = loader({
    react: { useCallback: callback => callback },
    "expo-router": { useFocusEffect: callback => { onFocus = callback; } },
    "@/contexts/activities": { useActivities: () => ({
      setRange: (start, end) => ranges.push([start, end]),
      reload: () => { reloads++; },
    }) },
  });
  const { useActivityWeek } = load("src/hooks/use-activity-week.ts");
  const { useActivityRange } = load("src/hooks/use-activity-range.ts");
  useActivityWeek("2026-12-12");
  const homeFocus = onFocus;
  useActivityRange("2026-12-01", "2026-12-31");
  const calendarFocus = onFocus;
  for (let visit = 0; visit < 3; visit++) { homeFocus(); calendarFocus(); }
  assert.equal(reloads, 0);
  assert.deepEqual(ranges[0], ["2026-12-07", "2026-12-13"]);
  assert.deepEqual(ranges[1], ["2026-12-01", "2026-12-31"]);
  assert.equal(ranges.length, 6);
});
