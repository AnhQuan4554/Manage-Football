import type { Match } from "@/features/matches/types";

export type PlayedMatch = Pick<
  Match,
  "id" | "opponentName" | "date" | "time" | "pitch" | "homeScore" | "awayScore"
> & {
  participantCount: number;
};

export const resultLabels = { win: "Thắng", draw: "Hòa", loss: "Thua" };

export function matchOutcome({
  homeScore,
  awayScore,
}: Pick<PlayedMatch, "homeScore" | "awayScore">) {
  if (homeScore === awayScore) return "draw";
  return homeScore > awayScore ? "win" : "loss";
}

// Dates are Vietnam calendar days. UTC arithmetic avoids shifting weeks on other devices.
const day = 86_400_000;
function monday(date: string) {
  const value = new Date(date + "T00:00:00Z");
  return value.getTime() - ((value.getUTCDay() + 6) % 7) * day;
}

export function weeklyForm(matches: PlayedMatch[], today: string) {
  const weekCount = 5;
  const start = monday(today) - (weekCount - 1) * 7 * day;
  const weeks = Array.from({ length: weekCount }, (_, index) => ({
    tuesday: new Date(start + (index * 7 + 1) * day).toISOString().slice(0, 10),
    matches: [] as PlayedMatch[],
  }));
  const counts = { win: 0, draw: 0, loss: 0 };
  for (const match of matches) {
    const week = weeks[(monday(match.date) - start) / (7 * day)];
    if (!week || match.date > today) continue;
    week.matches.push(match);
    counts[matchOutcome(match)]++;
  }
  return { weeks, counts };
}
