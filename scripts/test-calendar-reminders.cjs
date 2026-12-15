const { test } = require("node:test");
const assert = require("node:assert/strict");
const typescriptLoader = require("./helpers/load-typescript.cjs");
const load = typescriptLoader();
const { monthGrid, addMonths, monthDates, monthRange } = load("src/utils/calendar.ts");
const { dailyConstancy, describeConstancy } = load("src/utils/constancy.ts");
const { localDate, summarizeOccurrences } = load("src/utils/activity-progress.ts");

test("calendar handles leap years, Monday alignment, complete weeks and year boundaries", () => {
  const leap = monthDates(localDate("2028-02-01"));
  assert.equal(leap.length, 29);
  const march = monthGrid(localDate("2026-03-31"));
  assert.equal(march.length, 42);
  assert.equal(march[0], null);
  assert.equal(march[6].getDate(), 1); // Sunday is the last column.
  assert.equal(addMonths(localDate("2026-01-31"), 1).getDate(), 28);
  assert.deepEqual(monthRange(addMonths(localDate("2026-12-31"), 1)), { start: "2027-01-01", end: "2027-01-31" });
});

test("constancy distinguishes rest, untracked, incomplete, today and future dates", () => {
  const row = (id, date, completedAt = null, tracked = true) => ({ activityId: id, date, title: id, time: "15:00", list: "Personal", completedAt, tracked });
  const entries = [row("untracked", "2026-12-02", null, false), row("missed", "2026-12-03"),
    row("done", "2026-12-04", 1), row("today-pending", "2026-12-04"), row("future", "2026-12-05")];
  const days = dailyConstancy(entries, monthDates(localDate("2026-12-01")), "2026-12-04");
  assert.equal(days[0].percentage, null);
  assert.match(describeConstancy(days[0]), /descanso/);
  assert.match(describeConstancy(days[1]), /Sin seguimiento/);
  assert.equal(days[2].percentage, 0);
  assert.equal(days[2].missed, 1);
  assert.equal(days[3].percentage, 50);
  assert.equal(days[3].intensity, 2);
  assert.equal(days[3].missed, 0);
  assert.equal(days[4].percentage, null);
  assert.match(describeConstancy(days[4]), /futura/);
  assert.equal(summarizeOccurrences(entries, "2026-12-04").percentage, 50);
});

function reminderFixture(platform = "android", version = 34) {
  let granted = false;
  let scheduled = [];
  let requests = 0;
  const canceled = [];
  const calls = [];
  const notifications = {
    AndroidImportance: { HIGH: 4 }, IosAuthorizationStatus: { PROVISIONAL: 3 },
    SchedulableTriggerInputTypes: { DATE: "date" },
    setNotificationHandler: () => {},
    getExactAlarmPermissionsAsync: async () => ({ granted, canAskAgain: true }),
    requestExactAlarmPermissionsAsync: async () => { requests++; granted = true; return { granted, canAskAgain: true }; },
    getAllScheduledNotificationsAsync: async () => scheduled,
    cancelScheduledNotificationAsync: async id => { canceled.push(id); scheduled = scheduled.filter(row => row.identifier !== id); },
    scheduleNotificationAsync: async value => { calls.push(value); scheduled.push(value); },
  };
  const loader = typescriptLoader({ "expo-notifications": notifications, "react-native": { Platform: { OS: platform, Version: version } } });
  return { reminders: loader("src/services/reminders.ts"), setGranted: value => { granted = value; }, requests: () => requests, calls, canceled };
}
const planned = () => ({ id: "reminder", owner: "account-1", activityId: "a", date: "2026-12-12", at: Date.now() + 60_000, title: "Estudiar", body: "Tu actividad comienza ahora.", signature: "date-title-body" });

test("checking exact alarms never opens settings; only an explicit request does", async () => {
  const f = reminderFixture();
  assert.equal((await f.reminders.exactAlarmPermissionStatus()).allowed, false);
  assert.equal(f.requests(), 0);
  assert.equal((await f.reminders.exactAlarmPermissionStatus(true)).allowed, true);
  assert.equal(f.requests(), 1);
});

test("iOS and older Android do not request special alarm access", async () => {
  for (const [platform, version] of [["ios", 18], ["android", 30]]) {
    const f = reminderFixture(platform, version);
    assert.equal(f.reminders.exactAlarmsSupported, false);
    assert.equal((await f.reminders.exactAlarmPermissionStatus(true)).allowed, true);
    assert.equal(f.requests(), 0);
  }
});

test("permission changes recreate alarms once; denied access retains approximate reminders", async () => {
  const f = reminderFixture();
  const plan = [planned()];
  await f.reminders.reconcileReminders(plan, () => true);
  assert.equal(f.calls.length, 1);
  assert.match(f.calls[0].content.data.signature, /approximate/);
  f.setGranted(true);
  await f.reminders.reconcileReminders(plan, () => true);
  assert.equal(f.calls.length, 2);
  assert.equal(f.canceled.length, 1);
  assert.match(f.calls[1].content.data.signature, /exact/);
  await f.reminders.reconcileReminders(plan, () => true);
  assert.equal(f.calls.length, 2);
  f.setGranted(false);
  await f.reminders.reconcileReminders(plan, () => true);
  assert.equal(f.calls.length, 3);
  assert.match(f.calls[2].content.data.signature, /approximate/);
});
