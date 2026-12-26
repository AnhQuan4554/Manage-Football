import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import ts from "typescript";

function load(file, mocks = {}) {
  const source = readFileSync(new URL("../src/" + file + ".ts", import.meta.url), "utf8");
  const { outputText } = ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  });
  const exports = {};
  new Function("require", "exports", outputText)((key) => {
    assert.ok(key in mocks, "Unexpected dependency " + key);
    return mocks[key];
  }, exports);
  return exports;
}

const format = load("lib/utils/format");
const { paymentInputValue, paymentTimestamp, latestPayment, formatPaymentTime } = load(
  "features/statistics/utils/paymentTime",
  { "@/lib/utils/format": format },
);
const { weeklyForm, matchOutcome } = load("features/statistics/utils/form");

test("Vietnam picker uses the opening time minus five minutes, including year rollover", () => {
  assert.equal(paymentInputValue(Date.parse("2026-12-15T15:00:59+07:00")), "2026-12-15T14:55");
  assert.equal(paymentInputValue(Date.parse("2027-01-01T00:02:00+07:00")), "2026-12-31T23:57");
  assert.equal(paymentTimestamp("2026-12-15T14:55"), "2026-12-15T07:55:00.000Z");
  assert.equal(paymentTimestamp(""), null);
  assert.match(formatPaymentTime("2026-12-31T17:00:00Z"), /01\/01\/2027 · 00:00/);
});

test("only a fully settled month with known dates shows the last payment", () => {
  const item = { amountDue: 50000, missingAmount: 0, paidAt: "2026-10-30T18:30:00Z" };
  const last = { ...item, paidAt: "2026-11-01T06:05:00+07:00" };
  assert.equal(latestPayment([last, item]), "2026-10-31T23:05:00.000Z");
  assert.equal(latestPayment([last, { ...item, missingAmount: 1 }]), null);
  assert.equal(latestPayment([last, { ...item, paidAt: null }]), null);
  assert.equal(latestPayment([{ ...item, amountDue: 0 }]), null);
  assert.equal(latestPayment([]), null);
});

test("form keeps empty weeks and all matches in a week, even across New Year", () => {
  const match = { date: "2026-12-29", homeScore: 2, awayScore: 1 };
  const { weeks, counts } = weeklyForm(
    [
      match,
      { ...match, date: "2027-01-03", awayScore: 2 },
      { ...match, date: "2027-01-05", awayScore: 4 },
      { ...match, date: "2027-01-06" },
      { ...match, date: "2026-11-15" },
    ],
    "2027-01-05",
  );
  assert.equal(weeks.length, 5);
  assert.equal(weeks[3].matches.length, 2);
  assert.equal(weeks[4].tuesday, "2027-01-05");
  assert.equal(weeks[0].matches.length, 0);
  assert.deepEqual(counts, { win: 1, draw: 1, loss: 1 });
  assert.equal(matchOutcome({ homeScore: 0, awayScore: 0 }), "draw");
});

const response = load("lib/response");
const roster = [
  { id: "regular", status: "active", team_id: "home", is_regular: true },
  { id: "extra", status: "active", team_id: "home", is_regular: false },
  { id: "inactive", status: "inactive", team_id: "home", is_regular: true },
  { id: "foreign", status: "active", team_id: "other", is_regular: true },
];

function fixture(items = []) {
  const writes = [];
  const db = {
    auth: { getUser: async () => ({ data: { user: { id: "admin" } } }) },
    from(table) {
      const tables = {
        team_members: roster,
        collections: [
          { id: "collection", team_id: "home", match_id: "match", type: "match", status: "open" },
          { id: "party", team_id: "home", match_id: null, type: "party", status: "open" },
          { id: "draft", team_id: "home", match_id: null, type: "party", status: "draft" },
        ],
        collection_items: items,
      };
      let rows = tables[table] ?? [];
      let single = false;
      let pendingUpdate;
      function record(action, payload) {
        writes.push({ table, action, payload });
        rows = Array.isArray(payload) ? payload : [{ id: "new", ...rows[0], ...payload }];
        return query;
      }
      const query = {
        select: () => query,
        limit: () => query,
        eq(key, value) {
          rows = rows.filter((row) => row[key] === value);
          return query;
        },
        is(key, value) {
          return query.eq(key, value);
        },
        neq(key, value) {
          rows = rows.filter((row) => row[key] !== value);
          return query;
        },
        in(key, values) {
          rows = rows.filter((row) => values.includes(row[key]));
          return query;
        },
        maybeSingle() {
          single = true;
          return query;
        },
        not: () => query,
        order: () => query,
        single() {
          single = true;
          return query;
        },
        insert: (payload) => record("insert", payload),
        // PostgREST filters the original values before applying an update.
        update: (payload) => {
          pendingUpdate = payload;
          return query;
        },
        upsert: (payload) => record("upsert", payload),
        then(resolve) {
          if (pendingUpdate && rows.length) {
            writes.push({ table, action: "update", payload: pendingUpdate });
            rows = rows.map((row) => ({ ...row, ...pendingUpdate }));
          }
          resolve({ data: single ? rows[0] : rows, error: null });
        },
      };
      return query;
    },
  };
  const mocks = {
    "@/features/members/services/memberPricingStorage": load(
      "features/members/services/memberPricingStorage",
    ),
    "@/features/matches/utils/split": load("features/matches/utils/split"),
    "@/features/matches/guestTypes": load("features/matches/guestTypes"),
    "@/features/members/schemas/memberPricing": load("features/members/schemas/memberPricing"),
    "@/lib/response": response,
    "@/lib/supabase/server": { createClient: async () => db },
    "@/lib/supabase/timeout": { withSupabaseTimeout: async (query) => await query },
  };
  return {
    writes,
    ...load("features/matches/services/matchApiService", mocks),
    ...load("features/members/services/memberApiService", mocks),
  };
}

const base = { opponentName: "Test", matchDateTime: "2026-12-15T12:00:00Z", venueName: "Test" };
test("creation defaults to active regular members, explicit extra and empty lists win", async () => {
  for (const [input, expected] of [
    [{}, ["regular"]],
    [{ participantMemberIds: ["extra"] }, ["extra"]],
    [{ participantMemberIds: [] }, []],
  ]) {
    const { writes, createTeamMatch } = fixture();
    const result = await createTeamMatch("home", { ...base, ...input });
    assert.equal(result.success, true);
    const selected = writes.find(({ table }) => table === "match_participants")?.payload ?? [];
    assert.deepEqual(
      selected.map((row) => row.membership_id),
      expected,
    );
    assert.ok(
      writes.every(({ table }) => ["opponents", "matches", "match_participants"].includes(table)),
    );
  }
});

test("invalid membership and malformed selection fail before creating a match", async () => {
  for (const value of [["foreign"], ["inactive"], [null], "invalid"]) {
    const { writes, createTeamMatch } = fixture();
    assert.equal(
      (await createTeamMatch("home", { ...base, participantMemberIds: value })).success,
      false,
    );
    assert.deepEqual(writes, []);
  }
});

test("editing regular status accepts false and rejects non-boolean without touching matches", async () => {
  const { writes, updateTeamMember, listTeamMembers } = fixture();
  const list = await listTeamMembers("home");
  assert.equal(list.data[0].isRegular, true);
  assert.equal((await updateTeamMember("home", "regular", { isRegular: "false" })).success, false);
  assert.equal(writes.length, 0);
  await updateTeamMember("home", "regular", { isRegular: false });
  assert.equal(writes.length, 1);
  assert.equal(writes[0].table, "team_members");
  assert.equal(writes[0].payload.is_regular, false);
  await updateTeamMember("home", "regular", { nickname: "Test" });
  assert.ok(!("is_regular" in writes[1].payload));
});

const first = "2026-12-09T01:00:00Z";
const paidAt = "2026-12-15T07:55:00Z";
const payment = {
  id: "item",
  chargeable: true,
  collection_id: "collection",
  amount_due: 90000,
  amount_paid: 50000,
  status: "partial",
  paid_at: first,
  paid_by: "original-admin",
  fully_paid_at: null,
};

test("expense payments are team-scoped, reject stale balances and cannot settle a match or a draft", async () => {
  const input = {
    action: "mark_paid",
    itemIds: ["item"],
    paidAt,
    expectedMissing: { item: 40000 },
  };
  for (const [team, expenseId, balance] of [
    ["other", "party", 40000],
    ["home", "draft", 40000],
    ["home", "collection", 40000],
    ["home", "party", 30000],
  ]) {
    const api = fixture([{ ...payment, collection_id: expenseId }]);
    const result = await api.updateCollectionItemsPayment(
      team,
      { expenseId },
      { ...input, expectedMissing: { item: balance } },
    );
    assert.equal(result.success, false);
    assert.deepEqual(api.writes, []);
  }
  const api = fixture([{ ...payment, collection_id: "party" }]);
  const result = await api.updateCollectionItemsPayment("home", { expenseId: "party" }, input);
  assert.equal(result.success, true);
  assert.equal(result.data[0].amountPaid, 90000);
  assert.equal(result.data[0].paidAt, first);
  assert.equal(result.data[0].fullyPaidAt, paidAt);
});

test("a top-up records the chosen completion time without changing the original confirmation", async () => {
  for (const bulk of [true, false]) {
    const api = fixture([payment]);
    const input = { action: "mark_paid", paidAt };
    const result = bulk
      ? await api.updateCollectionItemsPayment("home", "match", { ...input, itemIds: ["item"] })
      : await api.updateCollectionItemPayment("home", "match", "item", input);
    assert.equal(result.success, true);
    const saved = bulk ? result.data[0] : result.data;
    assert.equal(saved.paidAt, first);
    assert.equal(saved.paidBy, "original-admin");
    assert.equal(saved.fullyPaidAt, paidAt);
    assert.equal(saved.amountPaid, 90000);
    assert.equal(api.writes.length, 1);
  }
});

test("undo clears both dates, malformed timestamps and duplicate confirmations make no writes", async () => {
  const full = { ...payment, status: "paid", amount_paid: 90000, fully_paid_at: paidAt };
  const api = fixture([full]);
  const result = await api.updateCollectionItemPayment("home", "match", "item", {
    action: "mark_unpaid",
  });
  assert.equal(result.data.paidAt, null);
  assert.equal(result.data.fullyPaidAt, null);
  assert.equal(result.data.amountPaid, 0);
  for (const [item, timestamp] of [
    [full, paidAt],
    [payment, "invalid"],
  ]) {
    const check = fixture([item]);
    assert.equal(
      (
        await check.updateCollectionItemsPayment("home", "match", {
          action: "mark_paid",
          itemIds: ["item"],
          paidAt: timestamp,
        })
      ).success,
      false,
    );
    assert.equal(check.writes.length, 0);
  }
});
