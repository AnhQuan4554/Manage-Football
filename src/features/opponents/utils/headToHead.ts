import type { Opponent } from "@/features/opponents/types";
import { matchOutcome } from "@/features/statistics/utils/form";

export type OpponentMatch = {
  id: string;
  team_id: string;
  opponent_name: string;
  opponent_phone: string | null;
  match_date_time: string;
  status: string;
  home_score: number;
  away_score: number;
  created_at: string;
  updated_at: string;
};

export function normalizeOpponentName(value: string) {
  return value.normalize("NFC").trim().replace(/\s+/g, " ");
}

export function opponentNameKey(value: string) {
  return normalizeOpponentName(value).toLocaleLowerCase("vi-VN");
}

export function aggregateOpponents(matches: OpponentMatch[], query = ""): Opponent[] {
  const opponents = new Map<string, Opponent>();
  const search = opponentNameKey(query);
  const sorted = [...matches].sort(
    (a, b) => Date.parse(b.match_date_time) - Date.parse(a.match_date_time),
  );

  for (const row of sorted) {
    if (row.status === "cancelled") continue;
    const name = normalizeOpponentName(row.opponent_name);
    const key = opponentNameKey(name);
    if (!name || !key.includes(search)) continue;
    // Scope the identity to a team even if a caller supplies more than one team's matches.
    const identity = row.team_id + ":" + key;
    let opponent = opponents.get(identity);
    if (!opponent) {
      opponent = {
        id: row.id,
        teamId: row.team_id,
        name,
        contactName: null,
        phone: null,
        note: null,
        lastPlayedAt: null,
        createdAt: row.created_at,
        updatedAt: row.updated_at,
        matchCount: 0,
        playedCount: 0,
        upcomingCount: 0,
        wins: 0,
        draws: 0,
        losses: 0,
        goalsFor: 0,
        goalsAgainst: 0,
        latestResult: null,
      };
      opponents.set(identity, opponent);
    }
    opponent.matchCount++;
    if (!opponent.phone && row.opponent_phone?.trim()) {
      opponent.phone = row.opponent_phone.trim();
    }
    if (row.status !== "completed") {
      opponent.upcomingCount++;
      continue;
    }
    const result = matchOutcome({ homeScore: row.home_score, awayScore: row.away_score });
    opponent.playedCount++;
    opponent[result === "win" ? "wins" : result === "draw" ? "draws" : "losses"]++;
    opponent.goalsFor += row.home_score;
    opponent.goalsAgainst += row.away_score;
    if (!opponent.latestResult) {
      opponent.lastPlayedAt = row.match_date_time;
      opponent.latestResult = {
        matchId: row.id,
        playedAt: row.match_date_time,
        homeScore: row.home_score,
        awayScore: row.away_score,
        outcome: result,
      };
    }
  }
  return [...opponents.values()];
}
