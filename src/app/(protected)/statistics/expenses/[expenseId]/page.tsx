import Link from "next/link";
import { notFound } from "next/navigation";
import { Alert } from "antd";
import { ArrowLeftOutlined } from "@ant-design/icons";
import { PageHeader } from "@/components/common/PageHeader";
import { isUuid } from "@/features/matches/schemas/goalScorers";
import { CollectionPaymentList } from "@/features/matches/components/CollectionPaymentList";
import { getMembers } from "@/features/members/services/memberService";
import { getFinance } from "@/features/statistics/services/finance";
import { payableItems, paymentRateLabel } from "@/features/matches/utils/paymentSummary";
import { formatVnd } from "@/lib/utils/format";

export default async function ExpenseDetail({
  params,
}: {
  params: Promise<{ expenseId: string }>;
}) {
  const { expenseId } = await params;
  if (!isUuid(expenseId)) notFound();
  const [result, members] = await Promise.all([getFinance("expenses", expenseId), getMembers()]);
  if (!result.data) return <Alert type="error" showIcon message={result.message} />;
  const expense = result.data.expenses[0];
  if (!expense) notFound();
  const items = payableItems(expense.items);
  const due = items.reduce((s, i) => s + i.amountDue, 0);
  const paid = items.reduce((s, i) => s + i.amountPaid, 0);
  const missing = items.reduce((s, i) => s + Math.max(0, i.amountDue - i.amountPaid), 0);
  return (
    <div className="page-stack">
      <Link href="/statistics/expenses" className="muted">
        <ArrowLeftOutlined /> Khoản khác
      </Link>
      <PageHeader
        title={expense.title}
        subtitle={
          expense.date.split("-").reverse().join("/") +
          " · " +
          items.length +
          " người · " +
          paymentRateLabel(items) +
          "/người"
        }
      />
      <section className="surface-card expense-preview">
        <div>
          <span>Chi phí</span>
          <strong>{formatVnd(expense.totalAmount)}</strong>
        </div>
        {due !== expense.totalAmount && (
          <div>
            <span>Phải thu sau làm tròn</span>
            <strong>{formatVnd(due)}</strong>
          </div>
        )}
        <div>
          <span>Đã thu</span>
          <strong>{formatVnd(paid)}</strong>
        </div>
        <div>
          <span>Còn thiếu</span>
          <strong>{formatVnd(missing)}</strong>
        </div>
        {expense.note && <p className="muted">{expense.note}</p>}
      </section>
      <section className="surface-card">
        <CollectionPaymentList
          teamId={expense.teamId}
          expenseId={expense.id}
          items={expense.items}
          members={members.data ?? []}
        />
      </section>
    </div>
  );
}
