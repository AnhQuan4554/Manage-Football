import { revalidatePath } from "next/cache";
import { requireAdmin } from "@/features/auth/server";
import {
  getMatchGoalScorers,
  saveMatchGoalScorers,
} from "@/features/matches/services/goalScorerService";
import { jsonResponse } from "@/lib/api/http";
import { fail } from "@/lib/response";

type Context = { params: Promise<{ teamId: string; matchId: string }> };

export async function GET(_request: Request, { params }: Context) {
  const { teamId, matchId } = await params;
  const result = await getMatchGoalScorers(teamId, matchId);
  return jsonResponse(
    result,
    result.success
      ? 200
      : result.error === "NOT_FOUND"
        ? 404
        : result.error === "SCORERS_NOT_READY"
          ? 503
          : 400,
  );
}

export async function PUT(request: Request, { params }: Context) {
  const permission = await requireAdmin();
  if (permission.status !== 200) return jsonResponse(permission.result, permission.status);
  const { teamId, matchId } = await params;
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return jsonResponse(fail("INVALID_JSON", "Dữ liệu gửi lên không hợp lệ."), 400);
  }
  const result = await saveMatchGoalScorers(teamId, matchId, body);
  if (result.success) {
    revalidatePath(`/matches/${matchId}`);
    revalidatePath("/statistics");
    revalidatePath("/statistics/matches");
  }
  return jsonResponse(
    result,
    result.success ? 200 : result.error === "SCORERS_NOT_READY" ? 503 : 400,
  );
}
