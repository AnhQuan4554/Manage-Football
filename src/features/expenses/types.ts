import type { MatchSplit } from "@/features/matches/paymentTypes";

export type Expense = {
  id: string;
  teamId: string;
  title: string;
  date: string;
  note: string | null;
  totalAmount: number;
  items: MatchSplit["items"];
};
