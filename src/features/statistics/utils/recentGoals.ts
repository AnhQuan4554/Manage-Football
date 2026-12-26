export type RecentMatch = {
  id: string;
  date: string;
  opponentName: string;
  homeScore: number;
  players: { id: string; name: string; goals: number | null }[];
};

export type GoalRecord = { match_id: string; participant_id: string; goals: number };
export type Attendee = {
  id: string;
  membership_id: string | null;
  guest_id: string | null;
  participant_name: string;
  response: string;
};

// A blank cell means that the goal allocation is still incomplete.
export function matchPlayers(attendees: Attendee[], homeScore: number, goals: GoalRecord[] | null) {
  const byPlayer = new Map(goals?.map((row) => [row.participant_id, row.goals]));
  const assigned = goals?.reduce((sum, row) => sum + row.goals, 0);
  return attendees.flatMap((person) => {
    const id = person.membership_id ?? person.guest_id;
    const count = byPlayer.get(person.id);
    if (!id || (person.response !== "going" && count === undefined)) return [];
    return [
      {
        id,
        name: person.participant_name + (person.guest_id ? " · Khách" : ""),
        goals: count ?? (assigned === homeScore ? 0 : null),
      },
    ];
  });
}

export function scorerRows(matches: RecentMatch[]) {
  const rows = new Map<
    string,
    { id: string; name: string; total: number; goals: (number | null)[] }
  >();
  for (const match of matches) {
    for (const player of match.players) {
      if (!player.goals || rows.has(player.id)) continue;
      const goals = matches.map(
        (item) => item.players.find((p) => p.id === player.id)?.goals ?? null,
      );
      rows.set(player.id, {
        id: player.id,
        name: player.name,
        total: goals.reduce<number>((sum, count) => sum + (count ?? 0), 0),
        goals,
      });
    }
  }
  return [...rows.values()].sort((a, b) => b.total - a.total || a.name.localeCompare(b.name, "vi"));
}
