import { formatDateTimeInZone } from "@/features/matches/services/matchService";
import { getCurrentTeam } from "@/features/team-profile/services/teamService";
import { fail, ok } from "@/lib/response";
import { createClient } from "@/lib/supabase/server";

export async function getCompletedMatches() {
  const team = (await getCurrentTeam()).data;
  if (!team) return fail("Không tìm thấy đội bóng");

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("matches")
    .select(
      "id, opponent_name, match_date_time, venue_name, home_score, away_score, match_participants!match_participants_match_id_fkey(response)",
    )
    .eq("team_id", team.id)
    .eq("status", "completed")
    .eq("match_participants.response", "going")
    .order("match_date_time", { ascending: false });

  if (error) return fail(error.message, "Không thể tải kết quả trận đấu.");
  return ok(
    data.map((row) => ({
      id: String(row.id),
      opponentName: String(row.opponent_name),
      pitch: String(row.venue_name),
      homeScore: Number(row.home_score),
      awayScore: Number(row.away_score),
      ...formatDateTimeInZone(row.match_date_time),
      participantCount: row.match_participants.length,
    })),
  );
}
