import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import ts from "typescript";

// All service calls below use an in-memory stub; these tests never contact a database.
function load(file, mocks = {}) {
  const source = readFileSync(new URL("../src/" + file + ".ts", import.meta.url), "utf8");
  const { outputText } = ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  });
  const exports = {};
  new Function("require", "exports", outputText)((name) => {
    assert.ok(name in mocks, "Unexpected dependency: " + name);
    return mocks[name];
  }, exports);
  return exports;
}
const response = load("lib/response");
const form = load("features/statistics/utils/form");
const { aggregateOpponents, opponentNameKey } = load("features/opponents/utils/headToHead", {
  "@/features/statistics/utils/form": form,
});
const schema = load("features/matches/schemas/goalScorers", { "@/lib/response": response });
const teamId = "00000000-0000-4000-8000-000000000001";
const matchId = "00000000-0000-4000-8000-000000000002";
const playerId = "abcdef00-0000-4000-8000-000000000003";
const otherPlayerId = "00000000-0000-4000-8000-000000000004";
const base = {
  id: matchId,
  team_id: teamId,
  opponent_name: "PinkStorm",
  opponent_phone: null,
  match_date_time: "2026-12-01T12:00:00Z",
  status: "completed",
  home_score: 3,
  away_score: 1,
  created_at: "2026-12-01T12:00:00Z",
  updated_at: "2026-12-01T12:00:00Z",
};

test("case, outer/inner whitespace and Unicode composition identify the same opponent", () => {
  assert.equal(opponentNameKey("  pinkSTORM \t"), opponentNameKey("PinkStorm"));
  assert.equal(
    opponentNameKey(" FC   Bình Minh "),
    opponentNameKey("fc bình minh".normalize("NFD")),
  );
  const [opponent] = aggregateOpponents([
    { ...base, opponent_name: " PinkStorm " },
    {
      ...base,
      id: "newer",
      opponent_name: "pinkSTORM",
      match_date_time: "2026-12-08T12:00:00Z",
      home_score: 1,
      away_score: 4,
      opponent_phone: " 0912345678 ",
    },
    { ...base, id: "draw", opponent_name: "pinkstorm ", home_score: 2, away_score: 2 },
  ]);
  assert.equal(opponent.matchCount, 3);
  assert.equal(opponent.wins, 1);
  assert.equal(opponent.draws, 1);
  assert.equal(opponent.losses, 1);
  assert.equal(opponent.goalsFor, 6);
  assert.equal(opponent.goalsAgainst, 7);
  assert.equal(opponent.latestResult.outcome, "loss");
  assert.equal(opponent.latestResult.matchId, "newer");
  assert.equal(opponent.phone, "0912345678");
});

test("scheduled/cancelled matches do not affect results, goals or most recent played match", () => {
  const result = aggregateOpponents([
    base,
    {
      ...base,
      id: "upcoming",
      status: "open",
      match_date_time: "2027-01-01T12:00:00Z",
      home_score: 99,
    },
    {
      ...base,
      id: "cancelled",
      status: "cancelled",
      match_date_time: "2027-01-02T12:00:00Z",
      home_score: 99,
    },
  ])[0];
  assert.equal(result.playedCount, 1);
  assert.equal(result.upcomingCount, 1);
  assert.equal(result.matchCount, 2);
  assert.equal(result.goalsFor, 3);
  assert.equal(result.wins, 1);
  assert.equal(result.latestResult.matchId, matchId);
  assert.equal(aggregateOpponents([{ ...base, status: "open" }])[0].latestResult, null);
});

test("opponent search normalizes spacing/case and keeps teams and different names separate", () => {
  const rows = [base, { ...base, team_id: "other-team" }, { ...base, opponent_name: "Pink Storm" }];
  assert.equal(aggregateOpponents(rows).length, 3);
  assert.equal(aggregateOpponents(rows, "  PINKstorm ").length, 2);
  assert.equal(aggregateOpponents(rows, "pink  storm").length, 1);
  assert.deepEqual(aggregateOpponents(rows, "unknown"), []);
});

test("goals accept one, five, custom larger counts and explicit empty lists; reject malformed and duplicate rows", () => {
  for (const goals of [1, 5, 6, 11]) {
    assert.deepEqual(
      schema.parseGoalScorers({ scorers: [{ participantId: playerId, goals }] }).data,
      [{ participantId: playerId, goals }],
    );
  }
  assert.deepEqual(schema.parseGoalScorers({ scorers: [] }).data, []);
  for (const body of [
    null,
    {},
    [],
    { scorers: null },
    { scorers: {} },
    ...[0, -1, 1.5, "2", null, NaN, Infinity, 2147483648].map((goals) => ({
      scorers: [{ participantId: playerId, goals }],
    })),
    { scorers: [{ participantId: "invalid", goals: 1 }] },
    {
      scorers: [
        { participantId: playerId, goals: 1 },
        { participantId: playerId.toUpperCase(), goals: 2 },
      ],
    },
  ])
    assert.equal(schema.parseGoalScorers(body).success, false, JSON.stringify(body));
});

function fixture({
  match = { id: matchId, home_score: 8, status: "completed", team_id: teamId },
  rpcError = null,
  tableError = null,
} = {}) {
  const calls = [];
  const tables = {
    matches: match ? [match] : [],
    match_participants: [
      { id: playerId, match_id: matchId, participant_name: "Player", response: "going" },
      {
        id: otherPlayerId,
        match_id: matchId,
        participant_name: "Historical scorer",
        response: "not_going",
      },
    ],
    match_goal_scorers: [{ match_id: matchId, participant_id: otherPlayerId, goals: 6 }],
  };
  const db = {
    from(table) {
      calls.push({ table, action: "read" });
      let rows = tables[table];
      assert.ok(rows, "Unexpected table read: " + table);
      let single = false;
      const query = {
        select: () => query,
        eq(key, value) {
          rows = rows.filter((row) => row[key] === value);
          return query;
        },
        order: () => query,
        maybeSingle() {
          single = true;
          return query;
        },
        then(resolve) {
          resolve({
            data: single ? (rows[0] ?? null) : rows,
            error: table === "match_goal_scorers" ? tableError : null,
          });
        },
      };
      return query;
    },
    async rpc(name, args) {
      calls.push({ action: "rpc", name, args });
      return { error: rpcError };
    },
  };
  let clients = 0;
  const service = load("features/matches/services/goalScorerService", {
    "@/lib/response": response,
    "@/features/matches/schemas/goalScorers": schema,
    "@/lib/supabase/server": {
      createClient: async () => {
        clients++;
        return db;
      },
    },
  });
  return { ...service, calls, clients: () => clients };
}

test("saving goals only calls the separate atomic RPC, without any finance/attendance write", async () => {
  const service = fixture();
  const scorers = [{ participantId: playerId, goals: 6 }];
  assert.equal(
    (
      await service.saveMatchGoalScorers(teamId, matchId, {
        scorers,
        pitchCost: 0,
        recalculateSplit: true,
      })
    ).success,
    true,
  );
  assert.deepEqual(service.calls, [
    {
      action: "rpc",
      name: "set_match_goal_scorers",
      args: { p_team_id: teamId, p_match_id: matchId, p_scorers: scorers },
    },
  ]);
});

test("invalid scorer payloads and invalid route IDs fail before acquiring a DB client", async () => {
  const service = fixture();
  assert.equal(
    (
      await service.saveMatchGoalScorers(teamId, matchId, {
        scorers: [{ participantId: playerId, goals: 0 }],
      })
    ).success,
    false,
  );
  assert.equal(
    (await service.saveMatchGoalScorers("bad", matchId, { scorers: [] })).success,
    false,
  );
  assert.equal((await service.getMatchGoalScorers(teamId, "bad")).success, false);
  assert.equal(service.clients(), 0);
});

test("goal reads include existing custom counts and preserve historical scorers after attendance changes", async () => {
  const service = fixture();
  const result = await service.getMatchGoalScorers(teamId, matchId);
  assert.equal(result.success, true);
  assert.equal(result.data.homeScore, 8);
  assert.deepEqual(result.data.scorers, [{ participantId: otherPlayerId, goals: 6 }]);
  assert.ok(result.data.participants.every((row) => row.eligible));
  assert.ok(service.calls.every((call) => call.action === "read"));
});

test("wrong-team/noncompleted matches cannot expose the scorer list", async () => {
  for (const match of [
    null,
    { id: matchId, team_id: "other-team", status: "completed" },
    { id: matchId, team_id: teamId, status: "open" },
  ]) {
    const service = fixture({ match });
    assert.equal((await service.getMatchGoalScorers(teamId, matchId)).success, false);
    assert.equal(service.calls.length, 1);
  }
});

test("missing schema and rejected RPCs surface failures without any fallback writes", async () => {
  const unavailable = fixture({ tableError: { code: "PGRST205", message: "missing" } });
  assert.equal((await unavailable.getMatchGoalScorers(teamId, matchId)).error, "SCORERS_NOT_READY");
  const missing = fixture({ rpcError: { code: "PGRST202", message: "missing" } });
  assert.equal(
    (await missing.saveMatchGoalScorers(teamId, matchId, { scorers: [] })).error,
    "SCORERS_NOT_READY",
  );
  const invalid = fixture({
    rpcError: { code: "P0001", message: "Tổng số bàn của cầu thủ vượt tỉ số đội mình." },
  });
  assert.match(
    (await invalid.saveMatchGoalScorers(teamId, matchId, { scorers: [] })).message,
    /vượt tỉ số/,
  );
  assert.equal(invalid.calls.length, 1);
});
