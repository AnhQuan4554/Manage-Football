import { Alert } from "antd";
import { PageHeader } from "@/components/common/PageHeader";
import { StatisticsTabs } from "@/features/statistics/components/StatisticsTabs";
import { ExpenseList } from "@/features/expenses/components/ExpenseList";
import { getFinance } from "@/features/statistics/services/finance";

export default async function ExpensesPage() {
  const result = await getFinance("expenses");
  return (
    <div className="page-stack">
      <PageHeader
        title="Thống kê"
        subtitle="Theo dõi tiền liên hoan, nước uống và các khoản ngoài trận đấu."
      />
      <StatisticsTabs current="expenses" />
      {result.data ? (
        <ExpenseList expenses={result.data.expenses} />
      ) : (
        <Alert type="error" message={result.message} showIcon />
      )}
    </div>
  );
}
