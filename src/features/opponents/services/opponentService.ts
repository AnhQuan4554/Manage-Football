import { createClient } from "@/lib/supabase/server";
import { fail, ok } from "@/lib/response";
import { getCurrentTeam } from "@/features/team-profile/services/teamService";
import type { CreateOpponentInput } from "@/features/opponents/types";
import { aggregateOpponents, type OpponentMatch } from "@/features/opponents/utils/headToHead";

export async function createOpponent(_teamId: string, _input: CreateOpponentInput) {
  return fail(
    "OPPONENTS_ARE_DERIVED_FROM_MATCHES",
    "Đối thủ sẽ tự lưu sau khi tạo trận có tên đối thủ",
  );
}

export async function listTeamOpponents(teamId: string, query?: string) {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("matches")
    .select(
      "id, team_id, opponent_name, opponent_phone, match_date_time, status, home_score, away_score, created_at, updated_at",
    )
    .eq("team_id", teamId)
    .neq("status", "cancelled")
    .not("opponent_name", "is", null)
    .order("match_date_time", { ascending: false });

  if (error) {
    return fail(error.message, "Không thể tải danh sách đối thủ");
  }

  return ok(aggregateOpponents((data ?? []) as OpponentMatch[], query));
}

export async function listOpponents(query?: string) {
  const teamResponse = await getCurrentTeam();
  if (!teamResponse.success || !teamResponse.data) {
    return fail(
      teamResponse.error ?? "Không thể tải đội hiện hành",
      teamResponse.message ?? "Không thể tải đội hiện hành",
    );
  }

  return listTeamOpponents(teamResponse.data.id, query);
}
