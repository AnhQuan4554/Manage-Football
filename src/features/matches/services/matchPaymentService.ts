import { ok } from "@/lib/response";
import { getMatchDetail, getMatches } from "@/features/matches/services/matchService";
import type { MatchDetailResponse } from "@/features/matches/services/matchApiService";
import { summarizeMatchSplit } from "@/features/matches/utils/paymentSummary";
export { summarizeMatchSplit } from "@/features/matches/utils/paymentSummary";
import type { MatchSplit } from "@/features/matches/paymentTypes";

type MatchCollection = NonNullable<MatchDetailResponse["collection"]>;

function splitFromCollection(matchId: string, collection: MatchCollection): MatchSplit {
  const includedMemberIds = collection.items
    .filter((item) => item.chargeable && Boolean(item.membershipId))
    .map((item) => item.membershipId as string);
  const paidMemberIds = collection.items
    .filter(
      (item) =>
        item.chargeable &&
        Boolean(item.membershipId) &&
        item.amountPaid >= item.amountDue &&
        item.amountDue > 0,
    )
    .map((item) => item.membershipId as string);

  return {
    matchId,
    totalAmount: collection.totalAmount,
    includedMemberIds,
    paidMemberIds,
    items: collection.items,
  };
}

export async function getMatchPaymentsOverview() {
  const matchesResponse = await getMatches();
  const completedMatches = (matchesResponse.data ?? []).filter(
    (match) => match.status === "completed",
  );

  const splitResults = await Promise.all(
    completedMatches.map(async (match) => {
      const detail = await getMatchDetail(match.id);
      return detail.data?.collection
        ? splitFromCollection(match.id, detail.data.collection)
        : undefined;
    }),
  );

  const matchSplits = splitResults.filter((item): item is MatchSplit => Boolean(item));
  const matchSplitSummaries = matchSplits.map((split) => summarizeMatchSplit(split));

  return ok({
    matchSplits,
    matchSplitSummaries,
    incompleteMatchCount: matchSplitSummaries.filter((item) => !item.isComplete).length,
  });
}

export async function getMatchSplit(matchId: string) {
  const matchResponse = await getMatchDetail(matchId);
  return ok(
    matchResponse.data?.collection
      ? splitFromCollection(matchId, matchResponse.data.collection)
      : undefined,
  );
}
