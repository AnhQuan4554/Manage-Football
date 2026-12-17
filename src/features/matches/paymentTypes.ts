import type { TeamMember } from "@/features/members/types";

export type MatchSplit = {
  matchId: string;
  totalAmount: number;
  includedMemberIds: string[];
  paidMemberIds: string[];
  items: {
    id: string;
    membershipId: string | null;
    guestId: string | null;
    participantName: string;
    amountDue: number;
    amountPaid: number;
    status: "unpaid" | "partial" | "paid" | "overpaid" | "waived";
    chargeable: boolean;
    note: string | null;
    paidAt: string | null;
    fullyPaidAt: string | null;
    paidBy: string | null;
    paymentNote: string | null;
  }[];
};

export type MatchSplitSummary = MatchSplit & {
  perHead: number;
  total: number;
  paid: number;
  totalCount: number;
  paidCount: number;
  unpaidCount: number;
  paidAmount: number;
  unpaidAmount: number;
  unpaidMemberIds: string[];
  isComplete: boolean;
  paidMembers?: TeamMember[];
  unpaidMembers?: TeamMember[];
};
