import { requireAdmin } from "@/features/auth/server";
import { jsonResponse } from "@/lib/api/http";
import { fail } from "@/lib/response";
import { updateCollectionItemPayment } from "@/features/matches/services/matchApiService";

type Context = { params: Promise<{ teamId: string; expenseId: string; itemId: string }> };

export async function PATCH(request: Request, { params }: Context) {
  const permission = await requireAdmin();
  if (permission.status !== 200) return jsonResponse(permission.result, permission.status);
  const { teamId, expenseId, itemId } = await params;
  let body;
  try {
    body = await request.json();
  } catch {
    return jsonResponse(fail("INVALID_JSON", "Dữ liệu không hợp lệ."), 400);
  }
  const result = await updateCollectionItemPayment(teamId, { expenseId }, itemId, body);
  return jsonResponse(result, result.success ? 200 : 400);
}
