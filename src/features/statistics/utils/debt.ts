import type { Expense } from "@/features/expenses/types";
import type { MatchSplit } from "@/features/matches/paymentTypes";
import type { TeamMember } from "@/features/members/types";
import type { FinanceMatch } from "@/features/statistics/services/finance";

export type DebtSource = Pick<Expense, "id" | "teamId" | "date" | "title" | "items"> & {
  kind: "match" | "expense";
};
export type DebtItem = Omit<DebtSource, "items"> & {
  itemId: string;
  paidAt: string | null;
  amountDue: number;
  amountPaid: number;
  missingAmount: number;
  status: MatchSplit["items"][number]["status"];
};
export type DebtRow = {
  memberId: string;
  name: string;
  dueAmount: number;
  paidAmount: number;
  missingAmount: number;
  matches: DebtItem[];
};

export function debtSources(
  splits: MatchSplit[],
  matches: Map<string, FinanceMatch>,
  expenses: Expense[],
): DebtSource[] {
  const sources: DebtSource[] = expenses.map((expense) => ({ ...expense, kind: "expense" }));
  for (const split of splits) {
    const match = matches.get(split.matchId);
    if (match)
      sources.push({
        id: match.id,
        teamId: match.teamId,
        date: match.date,
        title: "vs " + match.opponentName,
        kind: "match",
        items: split.items,
      });
  }
  return sources.sort((a, b) => b.date.localeCompare(a.date));
}

export function buildDebtReport(month: string, sources: DebtSource[], members: TeamMember[]) {
  const names = new Map(
    members.map((member) => [member.id, member.nickname?.trim() || member.fullName]),
  );
  const byMember = new Map<string, DebtRow>();
  for (const source of sources) {
    if (month !== "all" && source.date.slice(0, 7) !== month) continue;
    for (const item of source.items) {
      const memberId = item.membershipId ?? item.guestId;
      if (!memberId || !item.chargeable || item.status === "waived") continue;
      const row: DebtRow = byMember.get(memberId) ?? {
        memberId,
        name: names.get(memberId) ?? item.participantName + (item.guestId ? " · Khách" : ""),
        dueAmount: 0,
        paidAmount: 0,
        missingAmount: 0,
        matches: [],
      };
      const amountDue = Math.max(0, item.amountDue);
      const amountPaid = Math.max(0, item.amountPaid);
      const missingAmount = Math.max(0, amountDue - amountPaid);
      row.dueAmount += amountDue;
      row.paidAmount += amountPaid;
      row.missingAmount += missingAmount;
      row.matches.push({
        id: source.id,
        teamId: source.teamId,
        kind: source.kind,
        title: source.title,
        date: source.date,
        itemId: item.id,
        paidAt: item.fullyPaidAt ?? item.paidAt,
        amountDue,
        amountPaid,
        missingAmount,
        status: item.status,
      });
      byMember.set(memberId, row);
    }
  }
  const rows = [...byMember.values()].sort(
    (a, b) =>
      b.missingAmount - a.missingAmount ||
      b.dueAmount - a.dueAmount ||
      a.name.localeCompare(b.name, "vi"),
  );
  return {
    rows,
    byMember,
    totalDue: rows.reduce((s, r) => s + r.dueAmount, 0),
    totalPaid: rows.reduce((s, r) => s + r.paidAmount, 0),
    totalMissing: rows.reduce((s, r) => s + r.missingAmount, 0),
  };
}

export function isPayable(item: DebtItem) {
  return item.missingAmount > 0 && (item.status === "unpaid" || item.status === "partial");
}
export function monthLabel(key: string) {
  const [year, month] = key.split("-");
  return "Tháng " + Number(month) + "/" + year;
}

export function groupDebt(items: DebtItem[]) {
  const months = new Map<
    string,
    { month: string; match: number; expense: number; total: number; items: DebtItem[] }
  >();
  for (const item of items.filter(isPayable)) {
    const month = item.date.slice(0, 7);
    const row = months.get(month) ?? {
      month,
      match: 0,
      expense: 0,
      total: 0,
      items: [] as DebtItem[],
    };
    row[item.kind] += item.missingAmount;
    row.total += item.missingAmount;
    row.items.push(item);
    months.set(month, row);
  }
  return [...months.values()].sort((a, b) => a.month.localeCompare(b.month));
}

export function paymentGroups(items: DebtItem[]) {
  const groups = new Map<string, DebtItem[]>();
  for (const item of items.filter(isPayable)) {
    const route = item.kind === "match" ? "matches" : "expenses";
    const endpoint = `/api/teams/${item.teamId}/${route}/${item.id}/collection-items`;
    groups.set(endpoint, [...(groups.get(endpoint) ?? []), item]);
  }
  return groups;
}
