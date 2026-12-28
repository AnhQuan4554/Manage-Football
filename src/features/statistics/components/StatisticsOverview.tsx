"use client";

import { AdminOnly } from "@/features/auth/components/Permissions";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMemo, useRef, useState } from "react";
import { Alert, App, Button, Collapse, Modal, Progress, Tag } from "antd";
import { LogoLoading } from "@/components/common/LogoLoading";
import {
  payableItems,
  paymentRateLabel,
  summarizeMatchSplit,
} from "@/features/matches/utils/paymentSummary";
import type { MatchSplit } from "@/features/matches/paymentTypes";
import type { FinanceMatch as Match } from "@/features/statistics/services/finance";
import type { Expense } from "@/features/expenses/types";
import type { RecentMatch } from "@/features/statistics/utils/recentGoals";
import { PersonalStatistics } from "@/features/statistics/components/PersonalStatistics";
import {
  buildDebtReport,
  debtSources,
  groupDebt,
  monthLabel,
  paymentGroups,
  isPayable as isPayableDebtMatch,
  type DebtItem as MemberDebtMatch,
} from "@/features/statistics/utils/debt";
import { BarChartOutlined, DownOutlined } from "@ant-design/icons";
import type { TeamMember } from "@/features/members/types";
import { uiColors } from "@/lib/constants/colors";
import type { AppResponse } from "@/lib/response";
import {
  formatPaymentTime,
  latestPayment,
  paymentInputValue,
  paymentTimestamp,
} from "@/features/statistics/utils/paymentTime";
import { formatDateShort, formatVnd, getVietnamDateKey } from "@/lib/utils/format";

export function StatisticsOverview({
  split,
  match,
  members,
  matchSplits = [],
  matches = [],
  expenses = [],
  recent = [],
}: {
  split?: MatchSplit;
  match?: Match;
  members: TeamMember[];
  matchSplits?: MatchSplit[];
  matches?: Match[];
  expenses?: Expense[];
  recent?: RecentMatch[] | null;
}) {
  const router = useRouter();
  const { message } = App.useApp();
  const paymentSubmittingRef = useRef(false);
  const [paymentSubmittingKey, setPaymentSubmittingKey] = useState<string | null>(null);
  const [paymentConfirmation, setPaymentConfirmation] = useState<{
    memberName: string;
    paidAt: string;
    items: MemberDebtMatch[];
    submittingKey: string;
  } | null>(null);
  const matchById = useMemo(() => new Map(matches.map((item) => [item.id, item])), [matches]);
  const currentMonthKey = getVietnamDateKey().slice(0, 7);
  const [personalId, setPersonalId] = useState<string | null>(null);
  const [selectedDebtMonth, setSelectedDebtMonth] = useState(currentMonthKey);
  const latestSummary = split ? summarizeMatchSplit(split) : null;
  const splitSummaries = matchSplits
    .map((item) => ({
      split: item,
      match: matchById.get(item.matchId),
      summary: summarizeMatchSplit(item),
    }))
    .sort((a, b) => Number(a.summary.isComplete) - Number(b.summary.isComplete));
  const unpaidMatchSummaries = splitSummaries.filter((item) => !item.summary.isComplete);
  const sources = useMemo(
    () => debtSources(matchSplits, matchById, expenses),
    [matchSplits, matchById, expenses],
  );
  const debtMonthOptions = [
    ...new Set([currentMonthKey, ...sources.map((source) => source.date.slice(0, 7))]),
  ]
    .sort()
    .reverse();
  const allDebts = useMemo(() => buildDebtReport("all", sources, members), [sources, members]);
  const monthlyDebtReport = useMemo(
    () =>
      selectedDebtMonth === "all" ? allDebts : buildDebtReport(selectedDebtMonth, sources, members),
    [selectedDebtMonth, sources, members, allDebts],
  );
  const personal = personalId ? allDebts.byMember.get(personalId) : undefined;

  async function markDebtItemsPaid(
    items: MemberDebtMatch[],
    submittingKey: string,
    paidAt = new Date().toISOString(),
  ) {
    const payableItems = items.filter(isPayableDebtMatch);

    if (!payableItems.length || paymentSubmittingRef.current) {
      return;
    }

    const groups = paymentGroups(payableItems);

    paymentSubmittingRef.current = true;
    setPaymentSubmittingKey(submittingKey);
    let updatedCount = 0;

    try {
      for (const [endpoint, group] of groups) {
        const itemIds = group.map((item) => item.itemId);
        const expectedMissing = Object.fromEntries(
          group.map((item) => [item.itemId, item.missingAmount]),
        );
        const response = await fetch(endpoint, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ action: "mark_paid", itemIds, paidAt, expectedMissing }),
        });
        const payload = (await response.json()) as AppResponse<MatchSplit["items"]>;

        if (!response.ok || !payload.success) {
          throw new Error(payload.message ?? payload.error ?? "Không thể cập nhật tiền");
        }

        updatedCount += itemIds.length;
      }

      message.success(
        payableItems.length === 1
          ? "Đã xác nhận khoản tiền này"
          : `Đã xác nhận đủ ${payableItems.length} khoản tiền`,
      );
    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : "Không thể cập nhật tiền";

      if (updatedCount > 0) {
        message.warning(
          `Đã cập nhật ${updatedCount}/${payableItems.length} khoản. ${errorMessage}`,
        );
      } else {
        message.error(errorMessage);
      }
    } finally {
      router.refresh();
      paymentSubmittingRef.current = false;
      setPaymentSubmittingKey(null);
    }
  }

  async function confirmMemberDebtPaid() {
    if (!paymentConfirmation) {
      return;
    }

    const paidAt = paymentTimestamp(paymentConfirmation.paidAt);
    if (!paidAt) return;
    await markDebtItemsPaid(paymentConfirmation.items, paymentConfirmation.submittingKey, paidAt);
    setPaymentConfirmation(null);
  }

  return (
    <div className="page-stack statistics-page">
      <section className="surface-card member-debt-card">
        <div className="section-header member-debt-head">
          <h2>Công nợ</h2>
          <label className="member-debt-month-picker">
            <select
              aria-label="Tháng thống kê công nợ"
              value={selectedDebtMonth}
              onChange={(event) => setSelectedDebtMonth(event.target.value)}
            >
              <option value="all">Tất cả</option>
              {debtMonthOptions.map((option) => (
                <option key={option} value={option}>
                  {monthLabel(option)}
                </option>
              ))}
            </select>
          </label>
        </div>

        <div className="member-debt-stats">
          <MiniMoney label="Phải thu" value={monthlyDebtReport.totalDue} />
          <MiniMoney label="Đã thu" value={monthlyDebtReport.totalPaid} />
          <MiniMoney label="Còn thiếu" value={monthlyDebtReport.totalMissing} danger />
        </div>

        {monthlyDebtReport.rows.length ? (
          <div className="member-debt-list">
            {monthlyDebtReport.rows.map((row) => {
              const settledAt = latestPayment(row.matches);
              const payableMatches = row.matches.filter(isPayableDebtMatch);
              const rowSubmittingKey = `member:${row.memberId}`;
              const isRowSubmitting = paymentSubmittingKey === rowSubmittingKey;

              return (
                <details key={row.memberId} className="member-debt-row">
                  <summary>
                    <span className="member-debt-person">
                      <span className="member-debt-avatar">{getInitials(row.name)}</span>
                      <span className="member-debt-person-copy">
                        <strong title={row.name}>
                          {row.name} <DownOutlined className="debt-expand" aria-hidden />
                        </strong>
                        <small>
                          {row.matches.length} khoản · đã đóng {formatVnd(row.paidAmount)}
                        </small>
                        {settledAt && (
                          <small className="debt-paid-time">
                            Đóng đủ <time dateTime={settledAt}>{formatPaymentTime(settledAt)}</time>
                          </small>
                        )}
                      </span>
                    </span>
                    <span className="member-debt-money">
                      <span>
                        <small>Phải đóng</small>
                        <strong>{formatVnd(row.dueAmount)}</strong>
                      </span>
                      <span className={row.missingAmount > 0 ? "is-danger" : "is-success"}>
                        <small>Còn thiếu</small>
                        <strong>{formatVnd(row.missingAmount)}</strong>
                      </span>
                    </span>
                    <span className="debt-actions">
                      <Button
                        size="small"
                        className="personal-trigger"
                        icon={<BarChartOutlined />}
                        aria-label={`Xem thống kê của ${row.name}`}
                        disabled={Boolean(paymentSubmittingKey)}
                        onClick={(event) => {
                          event.preventDefault();
                          event.stopPropagation();
                          setPersonalId(row.memberId);
                        }}
                      >
                        Thống kê
                      </Button>
                      {payableMatches.length ? (
                        <AdminOnly>
                          <Button
                            type="primary"
                            size="small"
                            className="member-debt-pay-all"
                            aria-label={`Đóng đủ các khoản đang thiếu của ${row.name}`}
                            disabled={Boolean(paymentSubmittingKey)}
                            onClick={(event) => {
                              event.preventDefault();
                              event.stopPropagation();
                              setPaymentConfirmation({
                                memberName: row.name,
                                paidAt: paymentInputValue(),
                                items: payableMatches,
                                submittingKey: rowSubmittingKey,
                              });
                            }}
                          >
                            {selectedDebtMonth === "all" ? "Đóng đủ tất cả" : "Đóng đủ"}
                          </Button>
                        </AdminOnly>
                      ) : null}
                    </span>
                  </summary>
                  {isRowSubmitting ? (
                    <div className="member-debt-row-loading">
                      <LogoLoading
                        label={`Đang cập nhật ${payableMatches.length} khoản tiền...`}
                        size="sm"
                      />
                    </div>
                  ) : null}
                  <div className="member-debt-detail-list">
                    {row.matches.map((item) => {
                      const itemSubmittingKey = `item:${item.itemId}`;
                      const isItemSubmitting = paymentSubmittingKey === itemSubmittingKey;

                      return (
                        <div key={item.itemId} className="member-debt-detail">
                          <Link
                            href={
                              item.kind === "expense"
                                ? `/statistics/expenses/${item.id}`
                                : `/matches/${item.id}/payments`
                            }
                            className="member-debt-detail-match"
                          >
                            <strong>{item.title}</strong>
                            <small>{item.date.split("-").reverse().join("/")}</small>
                            {item.amountDue > 0 && !item.missingAmount && item.paidAt && (
                              <small className="debt-paid-time">
                                Đóng đủ{" "}
                                <time dateTime={item.paidAt}>{formatPaymentTime(item.paidAt)}</time>
                              </small>
                            )}
                          </Link>
                          <span>
                            <small>Đã đóng</small>
                            <strong>{formatVnd(item.amountPaid)}</strong>
                          </span>
                          <span className={item.missingAmount > 0 ? "is-danger" : "is-success"}>
                            <small>Còn thiếu</small>
                            <strong>{formatVnd(item.missingAmount)}</strong>
                          </span>
                          {isPayableDebtMatch(item) ? (
                            isItemSubmitting ? (
                              <div className="member-debt-action-loading">
                                <LogoLoading label="" size="sm" />
                              </div>
                            ) : (
                              <AdminOnly>
                                <Button
                                  type="primary"
                                  size="small"
                                  className="member-debt-pay-one"
                                  aria-label={`Xác nhận ${row.name} đã đóng đủ khoản ${item.title}`}
                                  disabled={Boolean(paymentSubmittingKey)}
                                  onClick={() => void markDebtItemsPaid([item], itemSubmittingKey)}
                                >
                                  Đã đóng
                                </Button>
                              </AdminOnly>
                            )
                          ) : null}
                        </div>
                      );
                    })}
                  </div>
                </details>
              );
            })}
          </div>
        ) : (
          <p className="member-debt-empty">Chưa có khoản thu trong thời gian này.</p>
        )}
      </section>

      {personal && (
        <PersonalStatistics
          row={personal}
          recent={recent}
          onClose={() => setPersonalId(null)}
          onPay={() => {
            setPersonalId(null);
            setPaymentConfirmation({
              memberName: personal.name,
              paidAt: paymentInputValue(),
              items: personal.matches.filter(isPayableDebtMatch),
              submittingKey: "member:" + personal.memberId,
            });
          }}
        />
      )}
      <AdminOnly>
        <Modal
          centered
          className="debt-dialog"
          title="Xác nhận đóng đủ"
          open={Boolean(paymentConfirmation)}
          onCancel={() => {
            if (!paymentSubmittingKey) setPaymentConfirmation(null);
          }}
          keyboard={!paymentSubmittingKey}
          footer={null}
          closable={!paymentSubmittingKey}
          maskClosable={!paymentSubmittingKey}
          destroyOnHidden
        >
          {paymentConfirmation ? (
            <div className="member-debt-confirm">
              <p>
                <strong>{paymentConfirmation.memberName}</strong> ·{" "}
                {paymentConfirmation.items.length} khoản chưa đóng đủ
              </p>
              <ul className="member-debt-confirm-list">
                {groupDebt(paymentConfirmation.items).map((group, _, months) => (
                  <li key={group.month} className="confirmed-month">
                    <details open={months.length === 1}>
                      <summary>
                        <DownOutlined aria-hidden />
                        <strong>{monthLabel(group.month)}</strong>
                        <strong>{formatVnd(group.total)}</strong>
                      </summary>
                      {group.items.map((item) => (
                        <div key={item.itemId}>
                          <small>
                            {formatDateShort(item.date)} · {item.title}
                          </small>
                          <small>{formatVnd(item.missingAmount)}</small>
                        </div>
                      ))}
                    </details>
                  </li>
                ))}
              </ul>
              <div className="debt-total">
                <span>Tổng thanh toán</span>
                <strong>
                  {formatVnd(
                    paymentConfirmation.items.reduce((sum, item) => sum + item.missingAmount, 0),
                  )}
                </strong>
              </div>
              <label className="debt-datetime">
                Thời điểm đóng đủ (giờ Việt Nam)
                <input
                  type="datetime-local"
                  className="field"
                  value={paymentConfirmation.paidAt}
                  disabled={Boolean(paymentSubmittingKey)}
                  required
                  onChange={(event) =>
                    setPaymentConfirmation({ ...paymentConfirmation, paidAt: event.target.value })
                  }
                />
              </label>
              {paymentSubmittingKey === paymentConfirmation.submittingKey ? (
                <LogoLoading
                  label={`Đang cập nhật ${paymentConfirmation.items.length} khoản...`}
                  size="sm"
                />
              ) : null}
              <div className="member-debt-confirm-actions">
                <Button
                  disabled={Boolean(paymentSubmittingKey)}
                  onClick={() => setPaymentConfirmation(null)}
                >
                  Hủy
                </Button>
                <Button
                  type="primary"
                  className="member-debt-confirm-button"
                  disabled={
                    Boolean(paymentSubmittingKey) || !paymentTimestamp(paymentConfirmation.paidAt)
                  }
                  onClick={() => void confirmMemberDebtPaid()}
                >
                  Xác nhận
                </Button>
              </div>
            </div>
          ) : null}
        </Modal>
      </AdminOnly>

      {split && match && latestSummary ? (
        <section className="surface-card statistics-latest-card">
          <div className="section-header">
            <div>
              <h2>Trận gần nhất</h2>
              <p className="muted" style={{ margin: "5px 0 0" }}>
                vs {match.opponentName} · {formatDateShort(match.date)}
              </p>
            </div>
            <Tag
              color={latestSummary.paid === latestSummary.total ? "success" : "gold"}
              style={{ marginInlineEnd: 0 }}
            >
              {latestSummary.paid}/{latestSummary.total}
            </Tag>
          </div>
          <div className="statistics-latest-money">
            <div>
              <span className="text-kicker">Mức đóng</span>
              <strong>{paymentRateLabel(split.items)}</strong>
            </div>
            <div>
              <span className="text-kicker">Đã đóng</span>
              <strong>
                {latestSummary.paid}/{latestSummary.total}
              </strong>
            </div>
          </div>
          <Progress
            percent={
              latestSummary.total ? Math.round((latestSummary.paid / latestSummary.total) * 100) : 0
            }
            showInfo={false}
            strokeColor={uiColors.brand.primary}
            trailColor="#ffd1e7"
          />
          <div className="statistics-latest-missing">
            <span className="muted">Còn thiếu</span>
            <strong>{formatVnd(latestSummary.unpaidAmount)}</strong>
          </div>
          {payableItems(split.items).some((item) => item.amountPaid < item.amountDue) ? (
            <div className="statistics-tag-list">
              {payableItems(split.items)
                .filter((item) => item.amountPaid < item.amountDue)
                .map((item) => (
                  <Tag key={item.id} color="magenta" style={{ marginInlineEnd: 0 }}>
                    {item.participantName}
                  </Tag>
                ))}
            </div>
          ) : null}
          <Link href={`/matches/${match.id}/payments`}>
            <AdminOnly>
              <Button type="primary" block className="statistics-primary-action">
                Quản lý thu tiền trận này
              </Button>
            </AdminOnly>
          </Link>
        </section>
      ) : null}

      <section className="surface-card">
        <div className="section-header">
          <div>
            <h2>Trận chưa đóng đủ</h2>
            <p className="muted" style={{ margin: "5px 0 0" }}>
              Chỉ cần mở từng trận để xem ai đã đóng và ai còn thiếu.
            </p>
          </div>
        </div>
        {unpaidMatchSummaries.length ? (
          <div className="page-stack" style={{ gap: 10 }}>
            {unpaidMatchSummaries.map(({ split: item, match, summary }) => (
              <Link
                key={item.matchId}
                href={`/matches/${item.matchId}/payments`}
                className="surface statistics-unpaid-row"
              >
                <span style={{ minWidth: 0 }}>
                  <strong>vs {match?.opponentName ?? "Chưa rõ đối thủ"}</strong>
                  <span className="muted">
                    {match
                      ? `${formatDateShort(match.date)} · ${paymentRateLabel(item.items)}`
                      : formatVnd(item.totalAmount)}
                  </span>
                </span>
                <Tag color="magenta" style={{ marginInlineEnd: 0 }}>
                  Thiếu {summary.unpaidCount}/{summary.totalCount}
                </Tag>
              </Link>
            ))}
          </div>
        ) : (
          <Alert
            type="success"
            showIcon
            message="Tất cả trận đã thu đủ"
            description="Không còn trận nào thiếu tiền sân trong danh sách hiện tại."
          />
        )}
      </section>

      <section className="page-stack">
        <div className="section-header">
          <div>
            <h2>Tiền sân theo trận</h2>
            <p className="muted" style={{ margin: "5px 0 0" }}>
              Click từng trận để xem ai đã đóng và còn thiếu.
            </p>
          </div>
        </div>
        <Collapse
          bordered={false}
          expandIconPosition="end"
          className="match-payments-collapse"
          items={matchSplits.map((item) => buildMatchSplitPanel(item, matchById.get(item.matchId)))}
        />
      </section>
    </div>
  );
}

function buildMatchSplitPanel(split: MatchSplit, match: Match | undefined) {
  const summary = summarizeMatchSplit(split);

  return {
    key: split.matchId,
    label: (
      <div className="statistics-split-panel-label">
        <span style={{ minWidth: 0 }}>
          <strong>vs {match?.opponentName ?? "Chưa rõ đối thủ"}</strong>
          <span className="muted">
            {match
              ? `${formatDateShort(match.date)} · ${formatVnd(split.totalAmount)} · ${paymentRateLabel(split.items)}`
              : formatVnd(split.totalAmount)}
          </span>
        </span>
        <Tag
          color={summary.paid === summary.total ? "success" : "gold"}
          style={{ marginInlineEnd: 0 }}
        >
          {summary.paid}/{summary.total}
        </Tag>
      </div>
    ),
    children: (
      <div className="page-stack" style={{ gap: 12 }}>
        <div className="statistics-split-money-grid">
          <div className="mini-money">
            <span className="text-kicker">Mức đóng</span>
            <strong>{paymentRateLabel(split.items)}</strong>
          </div>
          <MiniMoney label="Đã thu" value={summary.paidAmount} />
          <MiniMoney label="Còn thiếu" value={summary.unpaidAmount} danger />
        </div>
        <div>
          <span className="text-kicker">Còn thiếu</span>
          <div className="statistics-tag-list">
            {payableItems(split.items).some((item) => item.amountPaid < item.amountDue) ? (
              payableItems(split.items)
                .filter((item) => item.amountPaid < item.amountDue)
                .map((item) => (
                  <Tag key={item.id} color="magenta" style={{ marginInlineEnd: 0 }}>
                    {item.participantName} · {formatVnd(item.amountDue - item.amountPaid)}
                  </Tag>
                ))
            ) : (
              <Tag color="success">Đã thu đủ</Tag>
            )}
          </div>
        </div>
        <div>
          <span className="text-kicker">Đã đóng</span>
          <div className="statistics-tag-list">
            {payableItems(split.items)
              .filter((item) => item.amountPaid >= item.amountDue)
              .map((item) => (
                <Tag key={item.id} color="green" style={{ marginInlineEnd: 0 }}>
                  {item.participantName}
                </Tag>
              ))}
          </div>
        </div>
      </div>
    ),
  };
}

function MiniMoney({
  label,
  value,
  danger = false,
}: {
  label: string;
  value: number;
  danger?: boolean;
}) {
  return (
    <div className="mini-money" data-danger={danger || undefined}>
      <span className="text-kicker">{label}</span>
      <strong>{formatVnd(value)}</strong>
    </div>
  );
}

function getInitials(name: string) {
  return (
    name
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((part) => part[0]?.toUpperCase())
      .join("") || "PS"
  );
}
