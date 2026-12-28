import { Card, Statistic } from "antd";
import { BackButton } from "@/components/common/BackButton";
import { PageHeader } from "@/components/common/PageHeader";
import { CollectionPaymentList } from "@/features/matches/components/CollectionPaymentList";
import { getMatchById } from "@/features/matches/services/matchService";
import { getMatchSplit } from "@/features/matches/services/matchPaymentService";
import { getMembers } from "@/features/members/services/memberService";
import { paymentRateLabel, summarizeMatchSplit } from "@/features/matches/utils/paymentSummary";
import { formatVnd } from "@/lib/utils/format";

export default async function MatchPaymentsPage({
  params,
}: {
  params: Promise<{ matchId: string }>;
}) {
  const { matchId } = await params;
  const [match, split, members] = await Promise.all([
    getMatchById(matchId),
    getMatchSplit(matchId),
    getMembers(),
  ]);
  const matchData = match.data;
  const splitData = split.data;
  if (!matchData || !splitData) return <PageHeader title="Chưa có dữ liệu chia tiền" />;
  const summary = summarizeMatchSplit(splitData);

  return (
    <div className="page-stack match-payments-page">
      <BackButton label="Quay lại trận" fallbackHref={`/matches/${matchId}`} />
      <PageHeader
        variant="form"
        title="Chia tiền sân"
        subtitle={`Pinkstorm FC vs ${matchData.opponentName}`}
      />
      <Card className="surface">
        <Statistic title="Mức đóng" value={paymentRateLabel(splitData.items)} />
        <Statistic title="Số người cần đóng" value={summary.totalCount} />
        <Statistic title="Tổng tiền chia" value={formatVnd(splitData.totalAmount)} />
      </Card>
      <Card className="surface" title="Người trong danh sách chia tiền">
        <CollectionPaymentList
          teamId={matchData.teamId}
          matchId={matchId}
          items={splitData.items}
          members={members.data ?? []}
        />
      </Card>
    </div>
  );
}
