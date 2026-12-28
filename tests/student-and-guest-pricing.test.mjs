import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import ts from "typescript";

// Pure functions and an in-memory DB double only: no network or database writes.
function load(file, mocks = {}) {
  const source = readFileSync(new URL(`../src/${file}.ts`, import.meta.url), "utf8");
  const { outputText } = ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  });
  const exports = {};
  new Function("require", "exports", outputText)((name) => {
    assert.ok(name in mocks, `Unexpected dependency: ${name}`);
    return mocks[name];
  }, exports);
  return exports;
}
const split = load("features/matches/utils/split");
const guests = load("features/matches/guestTypes");
const pricing = load("features/members/schemas/memberPricing");
const response = load("lib/response");
const format = load("lib/utils/format");
const summary = load("features/matches/utils/paymentSummary", { "@/lib/utils/format": format });
const { calculateMatchCharges } = split;

test("fixed student fees are subtracted before normal members and guests split the rest", () => {
  const people = [
    { id: "student-1", fixedFee: 50000 },
    { id: "student-2", fixedFee: 50000 },
    ...Array.from({ length: 9 }, (_, index) => ({
      id: `normal-or-guest-${index}`,
      fixedFee: null,
    })),
  ];
  assert.deepEqual(calculateMatchCharges(1000000, people).amounts, [
    50000,
    50000,
    ...Array(9).fill(100000),
  ]);
  const result = calculateMatchCharges(300000, [
    { id: "s1", fixedFee: 35500 },
    { id: "s2", fixedFee: 50000 },
    { id: "member", fixedFee: null },
    { id: "guest", fixedFee: null },
  ]);
  assert.deepEqual(result.amounts, [35500, 50000, 108000, 108000]);
});

test("guest-only and matching student-only totals work; impossible allocations fail", () => {
  assert.deepEqual(
    calculateMatchCharges(100000, [{ id: "guest", fixedFee: null }]).amounts,
    [100000],
  );
  assert.deepEqual(
    calculateMatchCharges(50000, [{ id: "student", fixedFee: 50000 }]).amounts,
    [50000],
  );
  assert.deepEqual(calculateMatchCharges(0, [{ id: "free", fixedFee: 0 }]).amounts, [0]);
  for (const [total, people, step] of [
    [40000, [{ id: "s", fixedFee: 50000 }]],
    [60000, [{ id: "s", fixedFee: 50000 }]],
    [1000, []],
    [1000, [{ id: "s", fixedFee: -1 }]],
    [1000, [{ id: "s", fixedFee: NaN }]],
    [1000, [{ id: "s", fixedFee: null }], 0],
    [
      1000,
      [
        { id: "s", fixedFee: null },
        { id: "s", fixedFee: null },
      ],
    ],
  ])
    assert.throws(() => calculateMatchCharges(total, people, step));
});

const guestId = "00000000-0000-4000-8000-000000000001";
const foreignGuestId = "00000000-0000-4000-8000-000000000002";
function fixture({
  students = true,
  total = 250000,
  withGuest = true,
  items = [],
  legacyPricing = false,
  failOnce = null,
  pricingProbeThrows = false,
  failRosterReads = false,
} = {}) {
  let counter = 10;
  const db = {
    team_members: [
      {
        id: "student",
        team_id: "home",
        full_name: "Student",
        status: "active",
        member_type: students ? "student" : "normal",
        fixed_match_fee: students ? 50000 : null,
      },
      {
        id: "regular",
        team_id: "home",
        full_name: "Regular",
        status: "active",
        member_type: "normal",
        fixed_match_fee: null,
      },
      {
        id: "foreign",
        team_id: "other",
        status: "active",
        member_type: "normal",
        fixed_match_fee: null,
      },
    ],
    matches: [
      {
        id: "match",
        team_id: "home",
        opponent_name: "Opponent",
        match_date_time: "2026-12-15T12:00:00Z",
        venue_name: "Pitch",
        status: "completed",
        pitch_cost: total,
      },
    ],
    match_participants: [
      ...["student", "regular"].map((id) => ({
        id: `p-${id}`,
        match_id: "match",
        membership_id: id,
        guest_id: null,
        participant_name: id,
        response: "going",
        chargeable: true,
      })),
      ...(withGuest
        ? [
            {
              id: "p-guest",
              match_id: "match",
              membership_id: null,
              guest_id: guestId,
              participant_name: "Guest",
              response: "going",
              chargeable: true,
            },
          ]
        : []),
    ],
    guest_players: [
      { id: guestId, team_id: "home", name: "Guest" },
      { id: foreignGuestId, team_id: "other", name: "Foreign" },
    ],
    collections: [
      {
        id: "collection",
        team_id: "home",
        match_id: "match",
        total_amount: total,
        rounding_step: 1000,
        status: "open",
      },
    ],
    collection_items: structuredClone(items),
  };
  if (legacyPricing) {
    db.team_members.forEach((member) => {
      delete member.member_type;
      delete member.fixed_match_fee;
    });
  }
  const writes = [];
  const supabase = {
    from(table) {
      const filters = [];
      let action,
        payload,
        conflict,
        selectedColumns = "";
      let single = false;
      const query = {
        select(columns) {
          selectedColumns = columns;
          return query;
        },
        limit: () => query,
        order: () => query,
        eq(key, value) {
          filters.push((row) => row[key] === value);
          return query;
        },
        neq(key, value) {
          filters.push((row) => row[key] !== value);
          return query;
        },
        not(key, _operator, value) {
          filters.push((row) => row[key] !== value);
          return query;
        },
        in(key, values) {
          filters.push((row) => values.includes(row[key]));
          return query;
        },
        single() {
          single = true;
          return query;
        },
        maybeSingle() {
          single = true;
          return query;
        },
        insert(value) {
          action = "insert";
          payload = value;
          return query;
        },
        update(value) {
          action = "update";
          payload = value;
          return query;
        },
        upsert(value, options) {
          action = "upsert";
          payload = value;
          conflict = options?.onConflict;
          return query;
        },
        delete() {
          action = "delete";
          return query;
        },
        then(resolve) {
          if (table === "team_members" && failRosterReads)
            throw new Error("unexpected roster read");
          if (
            table === "team_members" &&
            pricingProbeThrows &&
            selectedColumns === "member_type, fixed_match_fee"
          ) {
            throw new Error("pricing probe network timeout");
          }
          if (failOnce && table === failOnce.table && action === failOnce.action) {
            failOnce = null;
            resolve({ data: null, error: { message: "simulated interrupted save" } });
            return;
          }
          if (
            table === "team_members" &&
            legacyPricing &&
            /member_type|fixed_match_fee/.test(selectedColumns)
          ) {
            resolve({
              data: null,
              error: { code: "42703", message: "column team_members.member_type does not exist" },
            });
            return;
          }
          db[table] ??= [];
          const matches = (row) => filters.every((filter) => filter(row));
          let rows = db[table].filter(matches);
          if (action) {
            writes.push({ table, action, payload: structuredClone(payload) });
            if (action === "delete") db[table] = db[table].filter((row) => !matches(row));
            else if (action === "update") rows.forEach((row) => Object.assign(row, payload));
            else {
              rows = (Array.isArray(payload) ? payload : [payload]).map((value) => {
                const old =
                  action === "upsert" &&
                  conflict &&
                  db[table].find((row) =>
                    conflict.split(",").every((key) => row[key] === value[key]),
                  );
                if (old) return Object.assign(old, value);
                const row = {
                  id: `00000000-0000-4000-8000-${String(counter++).padStart(12, "0")}`,
                  ...structuredClone(value),
                };
                db[table].push(row);
                return row;
              });
            }
          }
          resolve({ data: single ? (rows[0] ?? null) : rows, error: null });
        },
      };
      return query;
    },
  };
  const mocks = {
    "@/features/members/services/memberPricingStorage": load(
      "features/members/services/memberPricingStorage",
    ),
    "@/features/matches/utils/split": split,
    "@/features/matches/guestTypes": guests,
    "@/features/members/schemas/memberPricing": pricing,
    "@/lib/response": response,
    "@/lib/supabase/server": { createClient: async () => supabase },
    "@/lib/supabase/timeout": { withSupabaseTimeout: async (query) => await query },
  };
  return {
    db,
    writes,
    ...load("features/matches/services/matchApiService", mocks),
    ...load("features/members/services/memberApiService", mocks),
  };
}

test("old members can become students and return to normal without rewriting old match charges", async () => {
  const api = fixture();
  for (const invalid of [
    { memberType: "student" },
    { memberType: "student", fixedMatchFee: -1 },
    { memberType: "student", fixedMatchFee: "50000" },
    { fixedMatchFee: 50000 },
    { memberType: "normal", fixedMatchFee: 1000 },
    { memberType: "owner" },
  ])
    assert.equal((await api.updateTeamMember("home", "regular", invalid)).success, false);
  assert.equal(api.writes.length, 0);
  assert.equal(
    (await api.updateTeamMember("home", "regular", { memberType: "student", fixedMatchFee: 45000 }))
      .data.fixedMatchFee,
    45000,
  );
  const normal = await api.updateTeamMember("home", "regular", { memberType: "normal" });
  assert.equal(normal.data.memberType, "normal");
  assert.equal(normal.data.fixedMatchFee, null);
  assert.ok(api.writes.every((write) => write.table === "team_members"));
  const created = await api.createTeamMember("home", {
    fullName: "New student",
    shirtNumber: 7,
    memberType: "student",
    fixedMatchFee: 30000,
  });
  assert.equal(created.data.fixedMatchFee, 30000);
  assert.equal(created.data.role, "member");
});

test("pricing probe failures return an API error without attempting member writes", async () => {
  const api = fixture({ pricingProbeThrows: true });
  assert.equal(
    (await api.createTeamMember("home", { fullName: "Normal", shirtNumber: 1 })).success,
    false,
  );
  assert.equal(
    (await api.updateTeamMember("home", "regular", { nickname: "Changed" })).success,
    false,
  );
  assert.equal(api.writes.length, 0);
});

test("retrying interrupted guest saves reuses the draft ID and does not duplicate the guest or debt", async () => {
  const draftId = "00000000-0000-4000-8000-000000000003";
  for (const failOnce of [
    { table: "match_participants", action: "upsert" },
    { table: "collections", action: "update" },
  ]) {
    const api = fixture({ withGuest: false, failOnce });
    const body = { guests: [{ id: draftId, name: "New guest" }], recalculateSplit: true };
    assert.equal((await api.updateTeamMatch("home", "match", body)).success, false);
    assert.equal((await api.updateTeamMatch("home", "match", body)).success, true);
    assert.equal(api.db.guest_players.filter((guest) => guest.id === draftId).length, 1);
    assert.equal(
      api.writes.filter((write) => write.table === "guest_players" && write.action === "insert")
        .length,
      1,
    );
    assert.equal(
      api.db.match_participants.filter((person) => person.guest_id === draftId).length,
      1,
    );
    assert.equal(api.db.collection_items.filter((item) => item.guest_id === draftId).length, 1);
  }
});

test("a repeated create with the same draft guest cannot create a duplicate match", async () => {
  const api = fixture();
  const body = {
    opponentName: "Opponent",
    matchDateTime: "2026-12-22T12:00:00Z",
    venueName: "Pitch",
    participantMemberIds: [],
    guests: [{ id: "00000000-0000-4000-8000-000000000003", name: "New guest" }],
  };
  assert.equal((await api.createTeamMatch("home", body)).success, true);
  const saved = api.writes.length;
  assert.equal((await api.createTeamMatch("home", body)).success, false);
  assert.equal(api.writes.length, saved);
});

test("existing inactive participants remain editable on old matches while new inactive selections are rejected", async () => {
  const api = fixture();
  api.db.team_members.find((member) => member.id === "regular").status = "inactive";
  assert.equal(
    (
      await api.updateTeamMatch("home", "match", {
        participantMemberIds: ["student", "regular"],
        recalculateSplit: true,
      })
    ).success,
    true,
  );
  api.db.team_members.push({ id: "new-inactive", team_id: "home", status: "inactive" });
  const saved = api.writes.length;
  assert.equal(
    (
      await api.updateTeamMatch("home", "match", {
        participantMemberIds: ["student", "regular", "new-inactive"],
      })
    ).success,
    false,
  );
  assert.equal(api.writes.length, saved);
});

test("ordinary match edits do not depend on member pricing reads; malformed updates never write", async () => {
  const api = fixture({ failRosterReads: true });
  assert.equal((await api.updateTeamMatch("home", "match", { note: "New note" })).success, true);
  assert.equal(api.writes.length, 1);
  assert.equal(api.writes[0].table, "matches");
  for (const body of [
    { status: "invalid", guests: [{ name: "Guest" }] },
    { recalculateSplit: "false" },
    { pitchCost: 0.5 },
    { opponentName: 12 },
  ]) {
    assert.equal((await api.updateTeamMatch("home", "match", body)).success, false);
  }
  assert.equal(api.writes.length, 1);
});

test("legacy schema keeps member list/detail and ordinary create/edit working without pricing writes", async () => {
  const api = fixture({ legacyPricing: true });
  const listed = await api.listTeamMembers("home");
  assert.equal(listed.success, true);
  assert.equal(listed.data.length, 2);
  assert.ok(
    listed.data.every((member) => member.memberType === "normal" && member.fixedMatchFee === null),
  );
  assert.equal((await api.getTeamMember("home", "regular")).data.id, "regular");
  assert.equal(api.writes.length, 0);
  const created = await api.createTeamMember("home", {
    fullName: "Normal member",
    shirtNumber: 7,
    memberType: "normal",
    fixedMatchFee: null,
  });
  assert.equal(created.success, true);
  const updated = await api.updateTeamMember("home", "regular", {
    nickname: "Changed",
    memberType: "normal",
    fixedMatchFee: null,
  });
  assert.equal(updated.success, true);
  assert.equal(updated.data.nickname, "Changed");
  assert.ok(
    api.writes.every(
      ({ payload }) => !("member_type" in payload) && !("fixed_match_fee" in payload),
    ),
  );
  const previousWrites = api.writes.length;
  assert.equal(
    (await api.updateTeamMember("home", "regular", { memberType: "student", fixedMatchFee: 50000 }))
      .error,
    "MEMBER_PRICING_NOT_READY",
  );
  assert.equal(
    (
      await api.createTeamMember("home", {
        fullName: "Student",
        shirtNumber: 8,
        memberType: "student",
        fixedMatchFee: 50000,
      })
    ).error,
    "MEMBER_PRICING_NOT_READY",
  );
  assert.equal(api.writes.length, previousWrites);
});

test("legacy schema keeps match roster and equal splitting functional while pricing is pending", async () => {
  const api = fixture({ legacyPricing: true });
  const result = await api.recalculateMatchSplit("home", "match", {});
  assert.equal(result.success, true);
  assert.deepEqual(
    result.data.items.map((item) => item.amountDue),
    [84000, 84000, 84000],
  );
  assert.equal(
    (
      await api.createTeamMatch("home", {
        opponentName: "Opponent",
        venueName: "Pitch",
        matchDateTime: "2026-12-22T12:00:00Z",
        participantMemberIds: ["regular"],
      })
    ).success,
    true,
  );
});

test("compatibility fallback applies only to missing pricing columns, never auth/network/other errors", async () => {
  const { readMembersCompatible } = load("features/members/services/memberPricingStorage");
  for (const error of [
    { code: "42501", message: "permission denied for table team_members" },
    { code: "42703", message: "column team_members.full_name does not exist" },
    { code: "PGRST000", message: "network unavailable" },
  ]) {
    const calls = [];
    const result = await readMembersCompatible(async (includePricing) => {
      calls.push(includePricing);
      return { data: null, error };
    });
    assert.deepEqual(calls, [true]);
    assert.deepEqual(result.error, error);
  }
  for (const code of ["42703", "PGRST204"]) {
    const calls = [];
    const result = await readMembersCompatible(async (includePricing) => {
      calls.push(includePricing);
      return includePricing
        ? { data: null, error: { code, message: "missing fixed_match_fee column" } }
        : { data: [{ id: "kept" }], error: null };
    });
    assert.deepEqual(calls, [true, false]);
    assert.equal(result.data[0].id, "kept");
    assert.equal(result.pricingAvailable, false);
  }
});

test("recalculating creates guest charges, keeps their IDs and preserves paid money and dates", async () => {
  const paidAt = "2026-12-15T07:00:00Z";
  const api = fixture({
    items: [
      {
        id: "paid-guest-item",
        collection_id: "collection",
        membership_id: null,
        guest_id: guestId,
        amount_due: 90000,
        amount_paid: 100000,
        status: "overpaid",
        paid_at: paidAt,
        paid_by: "admin",
        fully_paid_at: paidAt,
      },
    ],
  });
  const result = await api.recalculateMatchSplit("home", "match", {});
  assert.equal(result.success, true);
  assert.deepEqual(
    result.data.items.map((item) => [item.membershipId ?? item.guestId, item.amountDue]).sort(),
    [
      ["student", 50000],
      ["regular", 100000],
      [guestId, 100000],
    ].sort(),
  );
  const guest = result.data.items.find((item) => item.guestId);
  assert.equal(guest.id, "paid-guest-item");
  assert.equal(guest.amountPaid, 100000);
  assert.equal(guest.paidAt, paidAt);
  assert.equal(guest.fullyPaidAt, paidAt);
  assert.equal(guest.status, "paid");
  await api.recalculateMatchSplit("home", "match", {});
  assert.equal(api.db.collection_items.length, 3);
});

test("split validation rejects foreign IDs and impossible fees before writing anything", async () => {
  for (const input of [
    { includedMemberIds: ["foreign"] },
    { includedMemberIds: "student" },
    { roundingStep: NaN },
  ]) {
    const api = fixture();
    assert.equal((await api.recalculateMatchSplit("home", "match", input)).success, false);
    assert.equal(api.writes.length, 0);
  }
  const api = fixture({ total: 10000 });
  assert.equal(
    (await api.updateTeamMatch("home", "match", { pitchCost: 10000, recalculateSplit: true }))
      .success,
    false,
  );
  assert.equal(api.writes.length, 0);
});

test("guest-only selection clears all members, preserves existing guest identity, and charges equally", async () => {
  const api = fixture();
  const result = await api.updateTeamMatch("home", "match", {
    participantMemberIds: [],
    guests: [{ id: guestId, name: "Renamed guest" }],
    recalculateSplit: true,
  });
  assert.equal(result.success, true);
  assert.ok(
    api.db.match_participants
      .filter((person) => person.membership_id)
      .every((person) => person.response === "not_going"),
  );
  assert.equal(api.db.guest_players.length, 2);
  assert.deepEqual(
    api.db.collection_items.map((item) => [item.guest_id, item.amount_due, item.participant_name]),
    [[guestId, 250000, "Renamed guest"]],
  );
  const repeated = await api.updateTeamMatch("home", "match", {
    participantMemberIds: [],
    guests: [{ id: guestId, name: "Renamed guest" }],
    recalculateSplit: true,
  });
  assert.equal(repeated.success, true);
  assert.equal(api.db.collection_items.length, 1);
});

test("bad guest payloads and guests from another match fail before mutating a match", async () => {
  for (const value of [
    null,
    "invalid",
    [{ name: " " }],
    [{ name: "x", id: foreignGuestId }],
    [
      { name: "x", id: guestId },
      { name: "y", id: guestId },
    ],
  ]) {
    const api = fixture();
    assert.equal((await api.updateTeamMatch("home", "match", { guests: value })).success, false);
    assert.equal(api.writes.length, 0);
  }
  const api = fixture();
  assert.equal(
    (await api.updateTeamMatch("other", "match", { guests: [{ name: "x" }] })).success,
    false,
  );
  assert.equal(api.writes.length, 0);
});

test("removing someone with a recorded payment is rejected before roster or collection writes", async () => {
  const items = [
    {
      id: "guest-payment",
      collection_id: "collection",
      membership_id: null,
      guest_id: guestId,
      amount_due: 100000,
      amount_paid: 100000,
      status: "paid",
    },
  ];
  const api = fixture({ items });
  const result = await api.updateTeamMatch("home", "match", {
    participantMemberIds: ["student", "regular"],
    guests: [],
    recalculateSplit: true,
  });
  assert.equal(result.error, "PAID_PARTICIPANT_REMOVED");
  assert.equal(api.writes.length, 0);
  const direct = fixture({ items: [{ ...items[0], membership_id: "regular", guest_id: null }] });
  assert.equal(
    (await direct.recalculateMatchSplit("home", "match", { includedMemberIds: ["student"] })).error,
    "PAID_PARTICIPANT_REMOVED",
  );
  assert.equal(direct.writes.length, 0);
});

test("removing unpaid guests clears attendance and obsolete debt without removing guest records", async () => {
  const api = fixture({
    items: [
      {
        id: "guest-unpaid",
        collection_id: "collection",
        membership_id: null,
        guest_id: guestId,
        amount_due: 100000,
        amount_paid: 0,
        status: "unpaid",
      },
    ],
  });
  assert.equal(
    (await api.updateTeamMatch("home", "match", { guests: [], recalculateSplit: true })).success,
    true,
  );
  assert.equal(api.db.match_participants.find((person) => person.guest_id)?.response, "not_going");
  assert.equal(
    api.db.collection_items.some((item) => item.guest_id),
    false,
  );
  assert.equal(api.db.guest_players.length, 2);
  assert.deepEqual(
    api.db.collection_items.map((item) => item.amount_due),
    [50000, 200000],
  );
});

test("a higher recalculated fee preserves partial money and clears the old completion date", async () => {
  const paidAt = "2026-12-15T07:00:00Z";
  const api = fixture({
    total: 350000,
    items: [
      {
        id: "guest-item",
        collection_id: "collection",
        membership_id: null,
        guest_id: guestId,
        amount_due: 100000,
        amount_paid: 100000,
        status: "paid",
        paid_at: paidAt,
        fully_paid_at: paidAt,
      },
    ],
  });
  const result = await api.recalculateMatchSplit("home", "match", {});
  const guest = result.data.items.find((item) => item.guestId);
  assert.equal(guest.amountDue, 150000);
  assert.equal(guest.amountPaid, 100000);
  assert.equal(guest.status, "partial");
  assert.equal(guest.paidAt, paidAt);
  assert.equal(guest.fullyPaidAt, null);
});

test("new matches accept guests with matching names as separate people", async () => {
  const api = fixture();
  const result = await api.createTeamMatch("home", {
    opponentName: "Opponent",
    matchDateTime: "2026-12-22T12:00:00Z",
    venueName: "Pitch",
    participantMemberIds: [],
    guests: [{ name: "Same name" }, { name: "Same name" }],
  });
  assert.equal(result.success, true);
  const selected = api.db.match_participants.filter((person) => person.match_id === result.data.id);
  assert.equal(selected.length, 2);
  assert.equal(new Set(selected.map((person) => person.guest_id)).size, 2);
});

test("summaries count guests, use actual debts, and keep overpayment separate from another person's debt", () => {
  const items = [
    {
      id: "s",
      membershipId: "student",
      guestId: null,
      chargeable: true,
      status: "paid",
      amountDue: 50000,
      amountPaid: 50000,
    },
    {
      id: "m",
      membershipId: "normal",
      guestId: null,
      chargeable: true,
      status: "overpaid",
      amountDue: 100000,
      amountPaid: 150000,
    },
    {
      id: "g",
      membershipId: null,
      guestId,
      chargeable: true,
      status: "partial",
      amountDue: 100000,
      amountPaid: 50000,
    },
  ];
  const result = summary.summarizeMatchSplit({
    items,
    includedMemberIds: ["student", "normal"],
    paidMemberIds: ["student", "normal"],
    totalAmount: 250000,
  });
  assert.equal(result.totalCount, 3);
  assert.equal(result.paidCount, 2);
  assert.equal(result.unpaidCount, 1);
  assert.equal(result.unpaidAmount, 50000);
  assert.equal(result.isComplete, false);
  assert.equal(result.perHead, null);
  assert.equal(summary.paymentRateLabel(items), "Theo từng người");
  assert.equal(summary.summarizeMatchSplit({ items: [items[2]] }).totalCount, 1);
});
