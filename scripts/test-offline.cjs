/* global __dirname */
// Exercise the production repository against real SQLite without a mobile runtime.
const { DatabaseSync } = require("node:sqlite");
const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const vm = require("node:vm");
const { randomUUID } = require("node:crypto");
const ts = require("typescript");

function fixture(t) {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), "planz-offline-"));
  const filename = path.join(directory, "test.db");
  let sqlite;
  let clock = "2026-12-12T18:00:00Z";
  let failOutbox = false;
  const adapters = [];
  const secureValues = new Map();
  let loadSession;
  class Clock extends Date {
    constructor(...args) { super(...(args.length ? args : [clock])); }
    static now() { return new Date(clock).getTime(); }
  }
  function runtime() {
    const cache = new Map();
    const load = (file) => {
      file = path.resolve(file);
      if (cache.has(file)) return cache.get(file).exports;
      const module = { exports: {} };
      cache.set(file, module);
      const source = ts.transpileModule(fs.readFileSync(file, "utf8"), {
        compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
      }).outputText;
      const customRequire = (name) => {
        if (name === "expo-secure-store") return {
          getItemAsync: async key => secureValues.get(key) ?? null,
          setItemAsync: async (key, value) => { secureValues.set(key, value); },
          deleteItemAsync: async key => { secureValues.delete(key); },
        };
        if (name === "expo-crypto") return { randomUUID };
        if (name === "expo-sqlite") return { openDatabaseAsync: async () => {
          sqlite = new DatabaseSync(filename);
          adapters.push(sqlite);
          const db = sqlite;
          return {
            execAsync: async sql => db.exec(sql),
            getFirstAsync: async (sql, ...args) => db.prepare(sql).get(...args) ?? null,
            getAllAsync: async (sql, ...args) => db.prepare(sql).all(...args),
            runAsync: async (sql, ...args) => {
              if (failOutbox && sql.startsWith("INSERT INTO sync_outbox")) throw new Error("Disk full");
              return db.prepare(sql).run(...args);
            },
            withTransactionAsync: async action => {
              db.exec("BEGIN");
              try { await action(); db.exec("COMMIT"); }
              catch (error) { db.exec("ROLLBACK"); throw error; }
            },
          };
        } };
        const resolved = name.startsWith("@/") ? path.join(__dirname, "../src", name.slice(2))
          : path.resolve(path.dirname(file), name);
        return load(resolved + ".ts");
      };
      const execute = vm.runInThisContext(`(function(require,module,exports,Date){${source}\n})`, { filename: file });
      execute(customRequire, module, module.exports, Clock);
      return module.exports;
    };
    loadSession = () => load(path.join(__dirname, "../src/utils/sesion.ts"));
    return load(path.join(__dirname, "../src/services/local-repository.ts"));
  }
  t.after(() => {
    for (const db of adapters) { try { db.close(); } catch {} }
    assert.equal(path.dirname(path.resolve(directory)), path.resolve(os.tmpdir()));
    assert.ok(path.basename(directory).startsWith("planz-offline-"));
    fs.rmSync(directory, { recursive: true, force: true });
  });
  return { repo: runtime(), reopen: runtime, session: () => loadSession(), setClock: value => { clock = value; }, failWrites: value => { failOutbox = value; } };
}
const input = { title: "Estudiar", date: "2026-12-12", time: "15:00", list: "Personal", reminder: "A la hora", recurrence: "Diariamente" };
const owner = '["https://server.test",1]';

test("SQLite retains changes, completions and pending operations across restart", async t => {
  const f = fixture(t);
  await f.repo.saveLocalActivity(owner, "activity-1", input, false);
  await f.repo.saveLocalActivity(owner, "activity-1", input, false);
  await f.repo.completeLocalActivity(owner, "activity-1", input.date, true);
  const repo = f.reopen();
  const restored = await repo.readLocalAgenda(owner, input.date, "2026-12-15");
  assert.equal(restored.activities.length, 1);
  assert.equal(restored.occurrences.length, 4);
  assert.ok(restored.occurrences.find(row => row.date === input.date).completedAt);
  assert.equal((await repo.pendingOperations(owner)).length, 2);
  assert.equal((await repo.readLocalAgenda('["https://server.test",2]', input.date, input.date)).activities.length, 0);
  assert.equal((await repo.readLocalAgenda('["https://other.test",1]', input.date, input.date)).activities.length, 0);
});

test("outbox failure rolls back the data change", async t => {
  const f = fixture(t);
  f.failWrites(true);
  await assert.rejects(f.repo.saveLocalActivity(owner, "lost", input, false), /Disk full/);
  assert.equal((await f.repo.readLocalAgenda(owner, input.date, input.date)).activities.length, 0);
  assert.equal((await f.repo.pendingOperations(owner)).length, 0);
  f.failWrites(false);
  await f.repo.saveLocalActivity(owner, "saved", input, false);
  assert.equal((await f.repo.pendingOperations(owner)).length, 1);
});

test("offline edits and archival freeze elapsed history and retain completions", async t => {
  const f = fixture(t);
  await f.repo.saveLocalActivity(owner, "a", input, false);
  f.setClock("2026-12-14T18:00:00Z");
  await f.repo.saveLocalActivity(owner, "a", { ...input, title: "Nuevo" }, true);
  const rows = (await f.repo.readLocalAgenda(owner, input.date, "2026-12-16")).occurrences;
  assert.equal(rows.find(row => row.date === "2026-12-13").title, "Estudiar");
  assert.equal(rows.find(row => row.date === "2026-12-14").title, "Nuevo");
  await f.repo.completeLocalActivity(owner, "a", "2026-12-14", true);
  await f.repo.archiveLocalActivity(owner, "a");
  const archived = await f.repo.readLocalAgenda(owner, input.date, "2026-12-16");
  assert.equal(archived.activities.length, 0);
  assert.equal(archived.occurrences.length, 3);
  assert.ok(archived.occurrences.find(row => row.date === "2026-12-14").completedAt);
});

test("remote pulls cannot overwrite pending edits or responses acknowledged during a pull", async t => {
  const f = fixture(t);
  await f.repo.saveLocalActivity(owner, "a", input, false);
  const snapshot = await f.repo.readLocalAgenda(owner, input.date, input.date);
  await f.repo.cacheRemoteAgenda(owner, input.date, input.date, { activities: [], occurrences: [] }, snapshot.version);
  assert.equal((await f.repo.readLocalAgenda(owner, input.date, input.date)).activities.length, 1);
  await f.repo.acknowledgeOperation(owner, (await f.repo.pendingOperations(owner))[0]);
  await f.repo.cacheRemoteAgenda(owner, input.date, input.date, { activities: [], occurrences: [] }, snapshot.version);
  assert.equal((await f.repo.readLocalAgenda(owner, input.date, input.date)).activities.length, 1);
});

test("board survives restart and ignores stale downloads and acknowledgements with newer pending edits", async t => {
  const f = fixture(t);
  const note = { id: randomUUID(), title: "Local", color: "verde", x: 0, y: 0, items: [] };
  await f.repo.updateLocalBoard(owner, () => [note]);
  await f.repo.cacheRemoteBoard(owner, { revision: 1, notes: [] });
  assert.equal((await f.reopen().readLocalBoard(owner)).notes.length, 1);
  await f.repo.updateLocalBoard(owner, notes => notes.map(row => ({ ...row, title: "Más nuevo" })));
  const first = (await f.repo.pendingOperations(owner))[0];
  await f.repo.acknowledgeOperation(owner, first, { revision: 2, notes: [note] });
  assert.equal((await f.repo.readLocalBoard(owner)).notes[0].title, "Más nuevo");
  await f.repo.acknowledgeOperation(owner, (await f.repo.pendingOperations(owner))[0], { revision: 3, notes: [{ ...note, title: "Más nuevo" }] });
  await f.repo.cacheRemoteBoard(owner, { revision: 2, notes: [] });
  assert.equal((await f.repo.readLocalBoard(owner)).revision, 3);
  assert.equal((await f.repo.pendingOperations(owner)).length, 0);
});

test("monthly and annual recurrences skip nonexistent dates", async t => {
  const f = fixture(t);
  await f.repo.saveLocalActivity(owner, "monthly", { ...input, date: "2027-01-31", recurrence: "Mensualmente" }, false);
  const rows = (await f.repo.readLocalAgenda(owner, "2027-01-01", "2027-03-31")).occurrences;
  assert.deepEqual(rows.map(row => row.date), ["2027-01-31", "2027-03-31"]);
  await assert.rejects(f.repo.completeLocalActivity(owner, "monthly", "2027-01-31", true));
});

test("board collections migrate General, isolate notes and retain CRUD operations after restart", async t => {
  const f = fixture(t);
  const id = randomUUID();
  const note = { id: randomUUID(), title: "Trabajo", color: "verde", x: 0.2, y: 4.5, items: [] };
  await f.repo.changeLocalBoard(owner, "board_create", id, "Trabajo");
  await f.repo.updateLocalBoard(owner, () => [note], id);
  await f.repo.changeLocalBoard(owner, "board_rename", id, "Oficina");
  const repo = f.reopen();
  let snapshot = await repo.readLocalBoard(owner);
  assert.equal(snapshot.boards[0].name, "General");
  assert.equal(snapshot.notes.length, 0);
  assert.equal(snapshot.boards[1].name, "Oficina");
  assert.equal(snapshot.boards[1].notes[0].y, 4.5);
  const operations = await repo.pendingOperations(owner);
  assert.deepEqual(operations.map(operation => operation.kind), ["board_create", "board", "board_rename"]);
  await repo.acknowledgeOperation(owner, operations[0], { revision: 1, notes: [], boards: [] });
  assert.equal((await repo.readLocalBoard(owner)).boards[1].notes.length, 1);
  await repo.changeLocalBoard(owner, "board_delete", id);
  snapshot = await repo.readLocalBoard(owner);
  assert.equal(snapshot.boards.length, 1);
  await assert.rejects(repo.updateLocalBoard(owner, () => [note], id));
  await repo.changeLocalBoard(owner, "board_delete", "general");
  assert.equal((await repo.readLocalBoard(owner)).boards.length, 0);
});

test("cached identity survives token rotation and is removed together with credentials", async t => {
  const f = fixture(t);
  const session = f.session();
  const user = { id: 1, username: "owner", email: "owner@example.test" };
  await session.guardarSesion({ access: "old-access", refresh: "old-refresh" });
  await session.guardarPerfilLocal("https://server.test", user);
  f.reopen();
  const restored = f.session();
  assert.deepEqual(await restored.obtenerPerfilLocal("https://server.test"), user);
  assert.equal(await restored.obtenerPerfilLocal("https://other.test"), null);
  await restored.guardarSesion({ access: "new-access", refresh: "new-refresh" });
  assert.deepEqual(await restored.obtenerPerfilLocal("https://server.test"), user);
  assert.equal(await restored.obtenerServidorSesion(), "https://server.test");
  await restored.eliminarSesion();
  assert.equal(await restored.obtenerTokens(), null);
  assert.equal(await restored.obtenerPerfilLocal("https://server.test"), null);
});
