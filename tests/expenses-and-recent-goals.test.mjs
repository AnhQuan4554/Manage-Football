import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import ts from "typescript";

function load(file, mocks = {}) {
  const src = readFileSync(new URL("../src/" + file + ".ts", import.meta.url), "utf8");
  const { outputText } = ts.transpileModule(src, {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  });
  const exports = {};
  new Function("require", "exports", outputText)((name) => {
    if (name in mocks) return mocks[name];
    assert.ok(name.startsWith("@/") && !name.includes("supabase"), "Unexpected import " + name);
    return load(name.slice(2), mocks);
  }, exports);
  return exports;
}

const { editThousands, parseMoneyInput } = load("lib/utils/format");
const { parseExpense, equalShare } = load("features/expenses/expenseInput");
const { debtSources, buildDebtReport, groupDebt, paymentGroups } = load(
  "features/statistics/utils/debt",
);
const { matchPlayers, scorerRows } = load("features/statistics/utils/recentGoals");

test("typing, replacing and deleting thousands keeps the caret before .000", () => {
  for (const [typed, expected] of [
    ["10", "10.000"],
    ["500", "500.000"],
    ["1500", "1.500.000"],
    ["10000", "10.000.000"],
  ]) {
    let formatted = "",
      pos = 0;
    for (const digit of typed) {
      ({ formatted, pos } = editThousands(
        formatted,
        formatted.slice(0, pos) + digit + formatted.slice(pos),
        pos + 1,
      ));
    }
    assert.equal(formatted, expected);
    assert.equal(pos, expected.length - 4);
    assert.equal(parseMoneyInput(formatted), Number(typed) * 1000);
    assert.equal(editThousands(formatted, "2", 1).formatted, "2.000");
    assert.equal(editThousands(formatted, "", 0).formatted, "");
  }
  assert.deepEqual(editThousands("10.000", "1.000", 1), { formatted: "1.000", pos: 1 });
  assert.equal(editThousands("1.000", "1.0000", 6).formatted, "10.000");
  assert.equal(editThousands("500.000", "50.000", 2).formatted, "50.000");
  assert.equal(editThousands("500.000", "500.00", 6).formatted, "50.000");
});

const uuid = (n) => "00000000-0000-4000-8000-" + String(n).padStart(12, "0");
const input = {
  id: uuid(1),
  title: "Ăn tối",
  note: "",
  date: "2026-12-25",
  totalAmount: 100000,
  participantMemberIds: [uuid(2), uuid(3)],
  guests: [{ name: "Khách", id: uuid(4) }],
};
test("expense validation excludes malformed dates, invalid money and duplicate participants", () => {
  for (const bad of [
    { date: "2026-02-30" },
    { totalAmount: -1 },
    { totalAmount: 2.5 },
    { title: " " },
    { guests: [{ name: "Anh", id: uuid(2) }] },
    { participantMemberIds: [uuid(2), uuid(2)] },
    { participantMemberIds: [], guests: [] },
    { guests: [{ name: "", id: uuid(8) }] },
  ])
    assert.equal(parseExpense({ ...input, ...bad }).success, false);
  assert.equal(parseExpense(input).success, true);
  assert.equal(equalShare(100000, [1, 2, 3]), 34000);
});

function fixture(failBatch = false) {
  const team = uuid(5);
  const tables = {
    team_members: [
      {
        id: uuid(2),
        team_id: team,
        status: "active",
        full_name: "An",
        fixed_match_fee: 5000,
        member_type: "student",
      },
      { id: uuid(3), team_id: team, status: "active", full_name: "Bình" },
    ],
    guest_players: [],
    collections: [],
    collection_items: [],
  };
  const db = {
    from(name) {
      assert.ok(name in tables, "unexpected table " + name);
      let rows = tables[name],
        one = false,
        update = null;
      const query = {
        select() {
          return query;
        },
        eq(k, v) {
          rows = rows.filter((row) => row[k] === v);
          return query;
        },
        is(k, v) {
          return query.eq(k, v);
        },
        in(k, ids) {
          rows = rows.filter((row) => ids.includes(row[k]));
          return query;
        },
        maybeSingle() {
          one = true;
          return query;
        },
        single() {
          one = true;
          return query;
        },
        update(fields) {
          update = fields;
          return query;
        },
        async insert(value) {
          const batch = Array.isArray(value) ? value : [value];
          if (name === "collection_items" && failBatch) {
            failBatch = false;
            return { error: { code: "timeout" } };
          }
          if (batch.some((item) => rows.some((row) => row.id === item.id)))
            return { error: { code: "23505" } };
          rows.push(...batch.map((item) => ({ match_id: null, ...item })));
          return { error: null };
        },
        then(resolve) {
          if (update) for (const row of rows) Object.assign(row, update);
          const data = rows.map((row) => ({
            ...row,
            collection_items: tables.collection_items.filter((i) => i.collection_id === row.id),
          }));
          resolve({ data: one ? data[0] : data, error: null });
        },
      };
      return query;
    },
  };
  return {
    tables,
    team,
    ...load("features/expenses/services/expenseService", {
      "@/lib/supabase/server": { createClient: async () => db },
    }),
  };
}

test("a student, member and guest pay equal amounts, with retries after a failed or successful request", async () => {
  const { tables, team, createExpense } = fixture(true);
  assert.equal((await createExpense(team, input)).success, false);
  assert.equal(tables.collections[0].status, "draft");
  assert.equal(tables.collection_items.length, 0);
  assert.equal((await createExpense(team, input)).success, true);
  assert.equal((await createExpense(team, input)).success, true);
  assert.equal(tables.collections.length, 1);
  assert.equal(tables.collections[0].status, "open");
  assert.equal(tables.collections[0].match_id, null);
  assert.equal(tables.guest_players.length, 1);
  assert.deepEqual(
    tables.collection_items.map((row) => row.amount_due),
    [34000, 34000, 34000],
  );
});
test("foreign or inactive members are rejected before any draft is created", async () => {
  const { tables, team, createExpense } = fixture();
  assert.equal((await createExpense(uuid(99), input)).success, false);
  tables.team_members[0].status = "inactive";
  assert.equal((await createExpense(team, input)).success, false);
  assert.equal(tables.collections.length, 0);
});

test("match debt and bulk payment exclude separate expenses for the same member and month", async () => {
  const item = { membershipId: "m", chargeable: true, status: "unpaid", amountPaid: 0 };
  const base = { team_id: "home", status: "open", match_id: null, due_date: "2026-12-22" };
  const rows = [
    {
      ...base,
      id: "a",
      type: "match",
      match_id: "game",
      matches: {
        team_id: "home",
        status: "completed",
        opponent_name: "A",
        match_date_time: "2026-12-22T12:00:00Z",
      },
      collection_items: [{ ...item, id: "1", amountDue: 277000 }],
    },
    ...["party", "other"].map((type) => ({
      ...base,
      id: type,
      type,
      collection_items: [{ ...item, id: type, amountDue: 331000 }],
    })),
  ];
  const { getFinance } = load("features/statistics/services/finance", {
    "@/features/team-profile/services/teamService": {
      getCurrentTeam: async () => ({ data: { id: "home" } }),
    },
    "@/features/matches/services/matchApiService": { normalizeCollectionItem: (i) => i },
    "@/lib/supabase/server": {
      createClient: async () => ({
        from() {
          let data = rows;
          return {
            select() {
              return this;
            },
            eq(k, v) {
              data = data.filter((r) => r[k] === v);
              return this;
            },
            in(k, vs) {
              data = data.filter((r) => vs.includes(r[k]));
              return this;
            },
            order() {
              return this;
            },
            range() {
              return this;
            },
            get data() {
              return data;
            },
          };
        },
      }),
    },
  });
  const { matches, matchSplits, expenses } = (await getFinance("matches")).data;
  assert.deepEqual(expenses, []);
  const sources = debtSources(matchSplits, new Map(matches.map((m) => [m.id, m])));
  for (const month of ["2026-12", "all"]) {
    const report = buildDebtReport(month, sources, []);
    assert.equal(report.totalDue, 277000);
    assert.equal(report.totalMissing, 277000);
    assert.deepEqual(
      [...paymentGroups(report.byMember.get("m").matches).keys()],
      ["/api/teams/home/matches/game/collection-items"],
    );
  }
  const separate = (await getFinance("expenses")).data;
  assert.deepEqual(separate.matchSplits, []);
  assert.deepEqual(
    separate.expenses.map((e) => e.id),
    ["party", "other"],
  );
  assert.deepEqual(
    (await getFinance("expenses", "party")).data.expenses.map((e) => e.id),
    ["party"],
  );
});

test("all-time debts group by year and month, exclude waived and paid rows, and keep identical names separate", () => {
  const item = {
    membershipId: "m",
    participantName: "An",
    amountDue: 100000,
    amountPaid: 0,
    status: "unpaid",
    chargeable: true,
  };
  const match = { id: "a", teamId: "home", opponentName: "A", date: "2026-11-30" };
  const splits = [
    {
      matchId: "a",
      items: [
        { ...item, id: "1" },
        { ...item, id: "2", status: "waived" },
        { ...item, id: "3", chargeable: false },
      ],
    },
    {
      matchId: "b",
      items: [
        { ...item, id: "4", amountDue: 250000, amountPaid: 50000, status: "partial" },
        { ...item, id: "5", membershipId: null, guestId: "g" },
      ],
    },
    {
      matchId: "c",
      items: [{ ...item, id: "6", status: "paid", amountPaid: 100000 }],
    },
  ];
  const sources = debtSources(
    splits,
    new Map([
      ["a", match],
      ["b", { ...match, id: "b", date: "2026-12-01" }],
      ["c", { ...match, id: "c", date: "2025-12-01" }],
    ]),
  );
  const report = buildDebtReport("all", sources, []);
  assert.equal(report.totalDue, 550000);
  assert.equal(report.totalPaid, 150000);
  assert.equal(report.totalMissing, 400000);
  assert.equal(report.byMember.get("g").missingAmount, 100000);
  const member = report.byMember.get("m");
  assert.equal(member.missingAmount, 300000);
  assert.deepEqual(
    groupDebt(member.matches).map((g) => [g.month, g.total]),
    [
      ["2026-11", 100000],
      ["2026-12", 200000],
    ],
  );
  assert.deepEqual([...paymentGroups(member.matches).keys()].sort(), [
    "/api/teams/home/matches/a/collection-items",
    "/api/teams/home/matches/b/collection-items",
  ]);
  assert.equal(buildDebtReport("2026-11", sources, []).totalMissing, 100000);
  assert.equal(buildDebtReport("2025-12", sources, []).totalMissing, 0);
});

test("last matches keep absent players, unknown counts and confirmed zero distinct", () => {
  const people = ["a", "b", "c"].map((id, i) => ({
    id,
    membership_id: id,
    participant_name: "Player " + id,
    response: i === 2 ? "not_going" : "going",
  }));
  const counts = (a, b) => [
    { participant_id: "a", goals: a },
    ...(b ? [{ participant_id: "b", goals: b }] : []),
  ];
  const matches = [
    matchPlayers(people, 2, counts(2, 0)),
    matchPlayers(people, 5, counts(1, 3)),
    matchPlayers(people, 3, []),
    matchPlayers(people, 0, null),
    matchPlayers(people, 0, []),
  ].map((players) => ({ players }));
  assert.equal(
    matches[0].players.find((p) => p.id === "c"),
    undefined,
  );
  assert.equal(matches[0].players[1].goals, 0);
  assert.equal(matches[2].players[1].goals, null);
  assert.equal(matches[3].players[1].goals, null);
  assert.equal(matchPlayers(people, 3, counts(1, 0))[1].goals, null);
  assert.deepEqual(
    scorerRows(matches).map((row) => [row.id, row.total, row.goals]),
    [
      ["a", 3, [2, 1, null, null, 0]],
      ["b", 3, [0, 3, null, null, 0]],
    ],
  );
});
