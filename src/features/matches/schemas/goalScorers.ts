import { fail, ok } from "@/lib/response";

export type GoalScorerInput = { participantId: string; goals: number };
export type MatchGoalScorers = {
  homeScore: number;
  participants: { id: string; name: string; eligible: boolean }[];
  scorers: GoalScorerInput[];
};

export const isUuid = (value: string) =>
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value);

export function parseGoalScorers(body: unknown) {
  if (!body || typeof body !== "object" || !("scorers" in body) || !Array.isArray(body.scorers)) {
    return fail("INVALID_SCORERS", "Danh sách cầu thủ ghi bàn không hợp lệ.");
  }
  const ids = new Set<string>();
  const scorers: GoalScorerInput[] = [];
  for (const row of body.scorers) {
    if (
      !row ||
      typeof row !== "object" ||
      typeof row.participantId !== "string" ||
      !isUuid(row.participantId) ||
      !Number.isInteger(row.goals) ||
      row.goals < 1 ||
      row.goals > 2147483647
    ) {
      return fail("INVALID_SCORER", "Chọn cầu thủ và nhập số bàn là số nguyên từ 1 trở lên.");
    }
    const participantId = row.participantId.toLowerCase();
    if (ids.has(participantId))
      return fail("DUPLICATE_SCORER", "Mỗi cầu thủ chỉ được chọn một lần.");
    ids.add(participantId);
    scorers.push({ participantId, goals: row.goals });
  }
  return ok(scorers);
}
