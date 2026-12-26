import { createClient } from "@/lib/supabase/server";
import { getCurrentTeam } from "@/features/team-profile/services/teamService";
import {
  collectionItemSelect,
  normalizeCollectionItem,
  type DbCollectionItem,
} from "@/features/matches/services/matchApiService";
import type { MatchSplit } from "@/features/matches/paymentTypes";
import type { Expense } from "@/features/expenses/types";
import type { Match } from "@/features/matches/types";
import { getVietnamDateKey } from "@/lib/utils/format";
import { fail, ok } from "@/lib/response";

export type FinanceMatch = Pick<Match, "id" | "teamId" | "opponentName" | "date">;

type Row = {
  id: string;
  team_id: string;
  match_id: string | null;
  title: string;
  total_amount: number;
  note: string | null;
  due_date: string | null;
  created_at: string;
  type: string;
  matches: {
    team_id: string;
    opponent_name: string;
    match_date_time: string;
    status: string;
  } | null;
  collection_items: DbCollectionItem[];
};

// Read the ledger in pages. Never show a partial total if a page fails.
export async function getFinance(scope: "all" | "expenses" = "all", expenseId?: string) {
  const team = (await getCurrentTeam()).data;
  if (!team) return fail("NO_TEAM", "Không tìm thấy đội bóng.");
  const db = await createClient();
  const expenses: Expense[] = [];
  const matches: FinanceMatch[] = [];
  const matchSplits: MatchSplit[] = [];
  const size = 100;
  for (let start = 0; ; start += size) {
    let query = db
      .from("collections")
      .select(
        `id,team_id,match_id,title,total_amount,note,due_date,created_at,type,matches(team_id,opponent_name,match_date_time,status),collection_items(${collectionItemSelect})`,
      )
      .eq("team_id", team.id)
      .in("status", ["open", "closed"])
      .in("type", scope === "all" ? ["match", "party", "other"] : ["party", "other"])
      .order("id")
      .range(start, start + size - 1);
    if (expenseId) query = query.eq("id", expenseId);
    const { data, error } = await query;
    if (error)
      return fail("LEDGER_READ_FAILED", "Không thể tải đầy đủ công nợ. Vui lòng tải lại trang.");
    for (const row of data as unknown as Row[]) {
      const items = row.collection_items.map(normalizeCollectionItem);
      const totalAmount = Number(row.total_amount);
      if (row.type === "match") {
        const match = row.matches;
        if (!row.match_id || !match || match.status !== "completed" || match.team_id !== team.id)
          continue;
        matches.push({
          id: row.match_id,
          teamId: team.id,
          opponentName: match.opponent_name,
          date: getVietnamDateKey(new Date(match.match_date_time)),
        });
        matchSplits.push({
          matchId: row.match_id,
          totalAmount,
          items,
          includedMemberIds: items.flatMap((i) =>
            i.chargeable && i.membershipId ? [i.membershipId] : [],
          ),
          paidMemberIds: items.flatMap((i) =>
            i.chargeable && i.membershipId && i.amountDue > 0 && i.amountPaid >= i.amountDue
              ? [i.membershipId]
              : [],
          ),
        });
      } else if (!row.match_id) {
        expenses.push({
          id: row.id,
          teamId: team.id,
          title: row.title,
          note: row.note,
          totalAmount,
          items,
          date: row.due_date ?? getVietnamDateKey(new Date(row.created_at)),
        });
      }
    }
    if (data.length < size) break;
  }
  const dates = new Map(matches.map((m) => [m.id, m.date]));
  matchSplits.sort((a, b) => dates.get(b.matchId)!.localeCompare(dates.get(a.matchId)!));
  expenses.sort((a, b) => b.date.localeCompare(a.date));
  return ok({ matches, matchSplits, expenses });
}
