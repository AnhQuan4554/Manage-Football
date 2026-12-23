import type { MatchSplit, MatchSplitSummary } from "@/features/matches/paymentTypes";
import { formatVnd } from "@/lib/utils/format";

type PaymentItem = MatchSplit["items"][number];

export function payableItems(items: PaymentItem[]) {
  return items.filter((item) => item.chargeable && item.status !== "waived" && item.amountDue > 0);
}

export function paymentRateLabel(items: PaymentItem[]) {
  const rates = new Set(items.filter((item) => item.chargeable).map((item) => item.amountDue));
  return rates.size > 1 ? "Theo từng người" : formatVnd(rates.values().next().value ?? 0);
}

export function summarizeMatchSplit(split: MatchSplit): MatchSplitSummary {
  const items = payableItems(split.items);
  const paid = items.filter((item) => item.amountPaid >= item.amountDue);
  const unpaid = items.filter((item) => item.amountPaid < item.amountDue);
  const rates = new Set(
    split.items.filter((item) => item.chargeable).map((item) => item.amountDue),
  );
  return {
    ...split,
    perHead: rates.size > 1 ? null : (rates.values().next().value ?? 0),
    total: items.length,
    totalCount: items.length,
    paid: paid.length,
    paidCount: paid.length,
    unpaidCount: unpaid.length,
    paidAmount: split.items.reduce((sum, item) => sum + item.amountPaid, 0),
    unpaidAmount: unpaid.reduce((sum, item) => sum + item.amountDue - item.amountPaid, 0),
    unpaidMemberIds: unpaid.flatMap((item) => (item.membershipId ? [item.membershipId] : [])),
    isComplete: unpaid.length === 0,
  };
}
