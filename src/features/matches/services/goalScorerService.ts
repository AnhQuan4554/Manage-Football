import { createClient } from "@/lib/supabase/server";
import { fail, ok, type AppResponse } from "@/lib/response";
import {
  isUuid,
  parseGoalScorers,
  type MatchGoalScorers,
} from "@/features/matches/schemas/goalScorers";

function scorerFailure(error: { code?: string; message: string }) {
  if (["42P01", "42883", "PGRST202", "PGRST205"].includes(error.code ?? "")) {
    return fail(
      "SCORERS_NOT_READY",
      "Tính năng ghi bàn đang chờ thiết lập. Bạn có thể bỏ qua và cập nhật sau.",
    );
  }
  return fail(
    error.code ?? "SCORERS_ERROR",
    error.code === "P0001"
      ? error.message
      : "Không thể lưu hoặc tải cầu thủ ghi bàn. Vui lòng thử lại.",
  );
}

export async function getMatchGoalScorers(
  teamId: string,
  matchId: string,
): Promise<AppResponse<MatchGoalScorers>> {
  if (!isUuid(teamId) || !isUuid(matchId))
    return fail("INVALID_ID", "Mã đội hoặc trận không hợp lệ.");
  const supabase = await createClient();
  const match = await supabase
    .from("matches")
    .select("id, home_score, status")
    .eq("team_id", teamId)
    .eq("id", matchId)
    .maybeSingle();
  if (match.error) return scorerFailure(match.error);
  if (!match.data) return fail("NOT_FOUND", "Không tìm thấy trận đấu.");
  if (match.data.status !== "completed")
    return fail("MATCH_NOT_COMPLETED", "Chỉ cập nhật ghi bàn cho trận đã đá.");

  const [participants, goals] = await Promise.all([
    supabase
      .from("match_participants")
      .select("id, participant_name, response")
      .eq("match_id", matchId)
      .order("created_at"),
    supabase.from("match_goal_scorers").select("participant_id, goals").eq("match_id", matchId),
  ]);
  if (participants.error) return scorerFailure(participants.error);
  if (goals.error) return scorerFailure(goals.error);
  const scorers = (goals.data ?? []).map((row) => ({
    participantId: String(row.participant_id),
    goals: Number(row.goals),
  }));
  const existingIds = new Set(scorers.map((row) => row.participantId));
  return ok({
    homeScore: Number(match.data.home_score),
    participants: (participants.data ?? []).map((row) => ({
      id: String(row.id),
      name: String(row.participant_name),
      eligible: row.response === "going" || existingIds.has(String(row.id)),
    })),
    scorers,
  });
}

export async function saveMatchGoalScorers(
  teamId: string,
  matchId: string,
  body: unknown,
): Promise<AppResponse<boolean>> {
  if (!isUuid(teamId) || !isUuid(matchId))
    return fail("INVALID_ID", "Mã đội hoặc trận không hợp lệ.");
  const parsed = parseGoalScorers(body);
  if (!parsed.success || !parsed.data)
    return fail(parsed.error ?? "INVALID_SCORERS", parsed.message);
  const supabase = await createClient();
  // One transaction replaces only scorer rows. Never call the match update or split services here.
  const { error } = await supabase.rpc("set_match_goal_scorers", {
    p_team_id: teamId,
    p_match_id: matchId,
    p_scorers: parsed.data,
  });
  if (error) return scorerFailure(error);
  return ok(true, "Đã lưu cầu thủ ghi bàn.");
}
