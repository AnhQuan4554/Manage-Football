import { getCurrentTeam } from "@/features/team-profile/services/teamService";
import { createClient } from "@/lib/supabase/server";
import { getVietnamDateKey } from "@/lib/utils/format";
import { matchPlayers, type RecentMatch } from "@/features/statistics/utils/recentGoals";

export async function getRecentGoals(limit: 3 | 5): Promise<RecentMatch[] | null> {
  const team = (await getCurrentTeam()).data;
  if (!team) return null;
  const db = await createClient();
  const { data, error } = await db
    .from("matches")
    .select(
      "id, match_date_time, opponent_name, home_score, match_participants!match_participants_match_id_fkey(id, membership_id, guest_id, participant_name, response)",
    )
    .eq("team_id", team.id)
    .eq("status", "completed")
    .lte("match_date_time", new Date().toISOString())
    .order("match_date_time", { ascending: false })
    .order("id")
    .limit(limit);
  if (error) return null;
  if (!data.length) return [];
  // Fetch separately so a pending migration never hides matches or attendance.
  const { data: goals } = await db
    .from("match_goal_scorers")
    .select("match_id, participant_id, goals")
    .in(
      "match_id",
      data.map((row) => row.id),
    );
  return data.map((row) => ({
    id: row.id,
    date: getVietnamDateKey(new Date(row.match_date_time)),
    opponentName: row.opponent_name,
    homeScore: Number(row.home_score),
    players: matchPlayers(
      row.match_participants,
      Number(row.home_score),
      goals?.filter((goal) => goal.match_id === row.id) ?? null,
    ),
  }));
}
