import { requireAdmin } from "@/features/auth/server";
import { jsonResponse } from "@/lib/api/http";
import { fail } from "@/lib/response";
import { createExpense } from "@/features/expenses/services/expenseService";

type Context = { params: Promise<{ teamId: string }> };

export async function POST(request: Request, { params }: Context) {
  const permission = await requireAdmin();
  if (permission.status !== 200) return jsonResponse(permission.result, permission.status);
  const { teamId } = await params;
  let body;
  try {
    body = await request.json();
  } catch {
    return jsonResponse(fail("INVALID_JSON", "Dữ liệu không hợp lệ."), 400);
  }
  const result = await createExpense(teamId, body);
  return jsonResponse(result, result.success ? 201 : 400);
}
