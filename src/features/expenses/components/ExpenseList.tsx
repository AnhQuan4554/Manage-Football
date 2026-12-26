import Link from "next/link";
import { Button, Tag } from "antd";
import { PlusOutlined, RightOutlined } from "@ant-design/icons";
import { AdminOnly } from "@/features/auth/components/Permissions";
import type { Expense } from "@/features/expenses/types";
import { payableItems, paymentRateLabel } from "@/features/matches/utils/paymentSummary";
import { formatVnd } from "@/lib/utils/format";

export function ExpenseList({ expenses }: { expenses: Expense[] }) {
  const items = payableItems(expenses.flatMap((expense) => expense.items));
  const due = items.reduce((s, i) => s + i.amountDue, 0);
  const paid = items.reduce((s, i) => s + i.amountPaid, 0);
  const missing = items.reduce((s, i) => s + Math.max(0, i.amountDue - i.amountPaid), 0);
  return (
    <section className="surface-card page-stack expense-list">
      <div className="section-header expense-heading">
        <h2>Khoản khác</h2>
        <AdminOnly>
          <Button href="/statistics/expenses/new" icon={<PlusOutlined />} type="primary">
            Tạo khoản thu
          </Button>
        </AdminOnly>
      </div>
      <div className="member-debt-stats">
        {(
          [
            ["Phải thu", due],
            ["Đã thu", paid],
            ["Còn thiếu", missing],
          ] as const
        ).map(([label, value]) => (
          <div className="mini-money" key={label} data-danger={label === "Còn thiếu" || undefined}>
            <span className="text-kicker">{label}</span>
            <strong>{formatVnd(value)}</strong>
          </div>
        ))}
      </div>
      {expenses.length ? (
        expenses.map((expense) => {
          const people = payableItems(expense.items);
          const left = people.reduce((s, i) => s + Math.max(0, i.amountDue - i.amountPaid), 0);
          return (
            <Link
              href={`/statistics/expenses/${expense.id}`}
              key={expense.id}
              className="expense-row"
            >
              <span>
                <strong>{expense.title}</strong>
                <small>
                  {expense.date.split("-").reverse().join("/")} · {people.length} người ·{" "}
                  {paymentRateLabel(people)}/người
                </small>
              </span>
              <span>
                <strong>{formatVnd(expense.totalAmount)}</strong>
                <Tag color={left ? "magenta" : "success"}>
                  {left ? "Thiếu " + formatVnd(left) : "Đã thu đủ"}
                </Tag>
              </span>
              <RightOutlined />
            </Link>
          );
        })
      ) : (
        <p className="muted">Chưa có khoản thu ngoài trận đấu.</p>
      )}
    </section>
  );
}
