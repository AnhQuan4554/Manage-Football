export type Opponent = {
  id: string;
  teamId: string;
  name: string;
  contactName: string | null;
  phone: string | null;
  note: string | null;
  lastPlayedAt: string | null;
  createdAt: string;
  updatedAt: string;
  matchCount: number;
  playedCount: number;
  upcomingCount: number;
  wins: number;
  draws: number;
  losses: number;
  goalsFor: number;
  goalsAgainst: number;
  latestResult: {
    matchId: string;
    playedAt: string;
    homeScore: number;
    awayScore: number;
    outcome: "win" | "draw" | "loss";
  } | null;
};

export type CreateOpponentInput = {
  name: string;
  contactName?: string;
  phone?: string;
  note?: string;
};
