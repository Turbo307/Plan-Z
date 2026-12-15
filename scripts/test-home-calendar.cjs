const { test } = require("node:test");
const assert = require("node:assert/strict");
const loader = require("./helpers/load-typescript.cjs");

test("Home navigates by day or month and returns to today collapsed on focus", () => {
  let cursor = 0;
  const state = [];
  let focus;
  const load = loader({
    react: {
      useState(initial) {
        const index = cursor++;
        if (!(index in state)) state[index] = typeof initial === "function" ? initial() : initial;
        return [state[index], value => { state[index] = typeof value === "function" ? value(state[index]) : value; }];
      },
      useCallback: callback => callback,
    },
    "expo-router": { useFocusEffect: callback => { focus = callback; } },
  });
  const { useHomeCalendar: renderHomeCalendar } = load("src/hooks/use-home-calendar.ts");
  const { dateKey } = load("src/utils/activity.ts");
  const render = () => { cursor = 0; return renderHomeCalendar(); };
  let calendar = render();
  calendar.setSelectedDate(new Date(2027, 0, 31, 12));
  calendar = render();
  calendar.navigate(1);
  assert.equal(dateKey(render().selectedDate), "2027-02-01");
  calendar.setSelectedDate(new Date(2027, 0, 31, 12));
  calendar.setExpanded(true);
  calendar = render();
  calendar.navigate(1);
  assert.equal(dateKey(render().selectedDate), "2027-02-28");
  focus();
  calendar = render();
  assert.equal(calendar.expanded, false);
  assert.equal(dateKey(calendar.selectedDate), dateKey(new Date()));
});
