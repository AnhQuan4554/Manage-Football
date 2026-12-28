import { PageHeader } from "@/components/common/PageHeader";
import { OpponentsListSection } from "@/features/opponents/components/OpponentsListSection";
import { listOpponents } from "@/features/opponents/services/opponentService";
import { StatisticsTabs } from "@/features/statistics/components/StatisticsTabs";

export default async function HeadToHeadStatisticsPage({
  searchParams,
}: {
  searchParams?: Promise<{ q?: string | string[] }>;
}) {
  const resolvedSearchParams = (await searchParams) ?? {};
  const query = Array.isArray(resolvedSearchParams.q)
    ? (resolvedSearchParams.q[0] ?? "")
    : (resolvedSearchParams.q ?? "");
  const opponentsResponse = await listOpponents(query);
  const opponents = opponentsResponse.data ?? [];
  const errorMessage = opponentsResponse.success
    ? undefined
    : (opponentsResponse.message ?? opponentsResponse.error ?? "Không thể tải lịch sử đối đầu.");

  return (
    <div className="page-stack">
      <PageHeader
        title="Lịch sử đối đầu"
        subtitle="Thành tích đối đầu, kết quả gần nhất và thông tin liên hệ các đội bạn."
      />
      <StatisticsTabs current="opponents" />
      <OpponentsListSection opponents={opponents} query={query} errorMessage={errorMessage} />
    </div>
  );
}
