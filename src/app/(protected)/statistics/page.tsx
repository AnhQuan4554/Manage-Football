import { Alert } from "antd";
import { StatisticsTabs } from "@/features/statistics/components/StatisticsTabs";
import { PageHeader } from "@/components/common/PageHeader";
import { StatisticsOverview } from "@/features/statistics/components/StatisticsOverview";
import { getFinance } from "@/features/statistics/services/finance";
import { getRecentGoals } from "@/features/statistics/services/recentGoals";
import { getMembers } from "@/features/members/services/memberService";

export default async function StatisticsPage() {
  const [result, members, recent] = await Promise.all([
    getFinance(),
    getMembers(),
    getRecentGoals(3),
  ]);
  const data = result.data;
  const split =
    data?.matchSplits.find((item) =>
      item.items.some(
        (person) =>
          person.chargeable && person.status !== "waived" && person.amountPaid < person.amountDue,
      ),
    ) ?? data?.matchSplits[0];
  const match = data?.matches.find((item) => item.id === split?.matchId);
  return (
    <div className="page-stack">
      <PageHeader
        title="Thống kê"
        subtitle="Theo dõi tiền sân, các khoản khác và công nợ từng người."
      />
      <StatisticsTabs current="finance" />
      {data ? (
        <StatisticsOverview
          split={split}
          match={match}
          members={members.data ?? []}
          matchSplits={data.matchSplits}
          matches={data.matches}
          expenses={data.expenses}
          recent={recent}
        />
      ) : (
        <Alert type="error" showIcon message={result.message} />
      )}
    </div>
  );
}
