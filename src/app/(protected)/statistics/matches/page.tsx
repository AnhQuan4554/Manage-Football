import { Alert } from "antd";
import { PageHeader } from "@/components/common/PageHeader";
import { MatchStatistics } from "@/features/statistics/components/MatchStatistics";
import { StatisticsTabs } from "@/features/statistics/components/StatisticsTabs";
import { getCompletedMatches } from "@/features/statistics/services/matchResults";
import { getRecentGoals } from "@/features/statistics/services/recentGoals";
import { getVietnamDateKey } from "@/lib/utils/format";

export default async function MatchStatisticsPage() {
  const [result, recent] = await Promise.all([getCompletedMatches(), getRecentGoals(5)]);
  return (
    <div className="page-stack">
      <PageHeader
        title="Thống kê"
        subtitle="Theo dõi phong độ từng tuần và kết quả các trận đã đá."
      />
      <StatisticsTabs current="matches" />
      {result.data ? (
        <MatchStatistics matches={result.data} today={getVietnamDateKey()} recent={recent} />
      ) : (
        <Alert
          type="error"
          showIcon
          message={result.message ?? "Không thể tải kết quả trận đấu."}
        />
      )}
    </div>
  );
}
