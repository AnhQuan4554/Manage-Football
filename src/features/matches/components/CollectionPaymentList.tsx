"use client";

import { AdminOnly, useCanManage } from "@/features/auth/components/Permissions";

import { App, Button, Checkbox, DatePicker, Input, Modal, Space, Tag, TimePicker } from "antd";
import dayjs, { type Dayjs } from "dayjs";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { LogoLoading } from "@/components/common/LogoLoading";
import { formatVnd } from "@/lib/utils/format";
import type { AppResponse } from "@/lib/response";
import type { MatchSplit } from "@/features/matches/paymentTypes";
import type { TeamMember } from "@/features/members/types";

type PaymentItem = MatchSplit["items"][number];

type PaymentPayload = AppResponse<PaymentItem>;
type BulkPaymentPayload = AppResponse<PaymentItem[]>;

const statusMeta: Record<PaymentItem["status"], { label: string; color: string }> = {
  unpaid: { label: "Chưa đóng", color: "default" },
  partial: { label: "Đóng thiếu", color: "gold" },
  paid: { label: "Đã đóng đủ", color: "success" },
  overpaid: { label: "Đóng thừa", color: "blue" },
  waived: { label: "Miễn đóng", color: "purple" },
};

function formatPaidAt(value: string | null) {
  if (!value) return null;

  return new Intl.DateTimeFormat("vi-VN", {
    dateStyle: "short",
    timeStyle: "short",
  }).format(new Date(value));
}

function getBalanceLabel(item: PaymentItem) {
  const delta = item.amountPaid - item.amountDue;

  if (delta > 0) return `Thừa ${formatVnd(delta)}`;
  if (delta < 0 && item.amountPaid > 0) return `Thiếu ${formatVnd(Math.abs(delta))}`;
  if (item.amountPaid <= 0) return "Chưa thu";
  return "Đủ tiền";
}

export function CollectionPaymentList({
  teamId,
  matchId,
  expenseId,
  items,
  members,
}: {
  teamId: string;
  items: PaymentItem[];
  members: TeamMember[];
} & ({ matchId: string; expenseId?: never } | { expenseId: string; matchId?: never })) {
  const endpoint = expenseId
    ? `/api/teams/${teamId}/expenses/${expenseId}/collection-items`
    : `/api/teams/${teamId}/matches/${matchId}/collection-items`;
  const router = useRouter();
  const canManage = useCanManage();
  const { message } = App.useApp();
  const [activeItem, setActiveItem] = useState<PaymentItem | null>(null);
  const [paidDate, setPaidDate] = useState<Dayjs>(dayjs());
  const [paidTime, setPaidTime] = useState<Dayjs>(dayjs());
  const [paymentNote, setPaymentNote] = useState("");
  const [submittingId, setSubmittingId] = useState<string | null>(null);
  const [bulkSubmitting, setBulkSubmitting] = useState(false);
  const [selectedItemIds, setSelectedItemIds] = useState<string[]>([]);
  const memberById = new Map(members.map((member) => [member.id, member]));
  const selectableItemIds = items
    .filter(
      (item) =>
        item.chargeable &&
        item.amountDue > item.amountPaid &&
        (item.status === "unpaid" || item.status === "partial"),
    )
    .map((item) => item.id);
  const selectableItemIdSet = new Set(selectableItemIds);
  const selectedSelectableCount = selectedItemIds.filter((itemId) =>
    selectableItemIdSet.has(itemId),
  ).length;
  const allSelectableSelected =
    selectableItemIds.length > 0 && selectedSelectableCount === selectableItemIds.length;
  const partiallySelected = selectedSelectableCount > 0 && !allSelectableSelected;

  function openPaidModal(item: PaymentItem) {
    const now = dayjs();
    setActiveItem(item);
    setPaidDate(now);
    setPaidTime(now);
    setPaymentNote(item.paymentNote ?? "");
  }

  function toggleSelectedItem(itemId: string, checked: boolean) {
    setSelectedItemIds((current) =>
      checked
        ? Array.from(new Set([...current, itemId]))
        : current.filter((selectedId) => selectedId !== itemId),
    );
  }

  function toggleAllSelected(checked: boolean) {
    setSelectedItemIds(checked ? selectableItemIds : []);
  }

  async function updateBulkPayments() {
    const itemIds = selectedItemIds.filter((itemId) => selectableItemIdSet.has(itemId));

    if (!itemIds.length) {
      message.warning("Chọn ít nhất một người chưa đóng");
      return;
    }

    setBulkSubmitting(true);
    const paidAt = dayjs().second(0).millisecond(0).toISOString();

    try {
      const response = await fetch(endpoint, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "mark_paid",
          itemIds,
          paidAt,
        }),
      });
      const payload = (await response.json()) as BulkPaymentPayload;

      if (!response.ok || !payload.success) {
        throw new Error(payload.message ?? payload.error ?? "Không thể cập nhật tiền");
      }

      message.success(payload.message ?? "Đã cập nhật tiền");
      setSelectedItemIds([]);
      router.refresh();
    } catch (error) {
      message.error(error instanceof Error ? error.message : "Không thể cập nhật tiền");
    } finally {
      setBulkSubmitting(false);
    }
  }

  async function updatePayment(item: PaymentItem, action: "mark_paid" | "mark_unpaid") {
    setSubmittingId(item.id);

    const paidAt = paidDate
      .hour(paidTime.hour())
      .minute(paidTime.minute())
      .second(0)
      .millisecond(0)
      .toISOString();

    try {
      const response = await fetch(`${endpoint}/${item.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action,
          paidAt,
          paymentNote,
        }),
      });
      const payload = (await response.json()) as PaymentPayload;

      if (!response.ok || !payload.success) {
        throw new Error(payload.message ?? payload.error ?? "Không thể cập nhật tiền");
      }

      message.success(payload.message ?? "Đã cập nhật tiền");
      setActiveItem(null);
      setSelectedItemIds((current) => current.filter((selectedId) => selectedId !== item.id));
      router.refresh();
    } catch (error) {
      message.error(error instanceof Error ? error.message : "Không thể cập nhật tiền");
    } finally {
      setSubmittingId(null);
    }
  }

  return (
    <>
      <div className="collection-payment-list">
        <AdminOnly>
          <div className="collection-payment-toolbar">
            <Checkbox
              checked={allSelectableSelected}
              indeterminate={partiallySelected}
              disabled={!selectableItemIds.length || bulkSubmitting}
              onChange={(event) => toggleAllSelected(event.target.checked)}
            >
              Chọn người chưa đóng
            </Checkbox>
            <Button
              type="primary"
              onClick={updateBulkPayments}
              disabled={!selectedSelectableCount || bulkSubmitting}
            >
              {selectedSelectableCount ? `Đã đóng (${selectedSelectableCount})` : "Đã đóng"}
            </Button>
          </div>
        </AdminOnly>
        {bulkSubmitting ? <LogoLoading label="Đang cập nhật nhiều người..." size="sm" /> : null}

        {items.map((item) => {
          const member = item.membershipId ? memberById.get(item.membershipId) : undefined;
          const meta = statusMeta[item.status];
          const paidAt = formatPaidAt(item.paidAt);
          const canMarkPaid =
            item.chargeable &&
            item.amountDue > item.amountPaid &&
            (item.status === "unpaid" || item.status === "partial");
          const canUndo = item.status === "paid" || item.status === "overpaid";
          const isSubmitting = submittingId === item.id;
          const isSelectable = selectableItemIdSet.has(item.id);

          return (
            <div
              key={item.id}
              aria-busy={isSubmitting}
              className="collection-payment-row"
              data-manage={canManage || undefined}
            >
              <AdminOnly>
                <Checkbox
                  checked={selectedItemIds.includes(item.id)}
                  disabled={!isSelectable || isSubmitting || bulkSubmitting}
                  onChange={(event) => toggleSelectedItem(item.id, event.target.checked)}
                  aria-label={`Chọn ${member?.nickname || item.participantName}`}
                />
              </AdminOnly>

              <div className="payment-person">
                <strong>
                  {member?.nickname || item.participantName}
                  {item.guestId ? " · Khách" : ""}
                </strong>
                <Tag color={meta.color}>{meta.label}</Tag>
              </div>
              <div className="payment-amounts">
                <span>
                  Phải đóng <b>{formatVnd(item.amountDue)}</b>
                </span>
                <span>
                  Đã đóng <b>{formatVnd(item.amountPaid)}</b>
                </span>
                {(item.status === "partial" || item.status === "overpaid") && (
                  <strong>{getBalanceLabel(item)}</strong>
                )}
                {paidAt && <small>Xác nhận lần đầu: {paidAt}</small>}
                {isSubmitting && <LogoLoading label="Đang cập nhật tiền..." size="sm" />}
              </div>
              <AdminOnly>
                <div className="payment-actions">
                  {canMarkPaid ? (
                    <Button
                      type="primary"
                      onClick={() => openPaidModal(item)}
                      disabled={isSubmitting || bulkSubmitting}
                    >
                      {item.status === "partial" ? "Xác nhận đủ" : "Đã đóng"}
                    </Button>
                  ) : null}
                  {canUndo ? (
                    <Button
                      danger
                      onClick={() => updatePayment(item, "mark_unpaid")}
                      disabled={isSubmitting || bulkSubmitting}
                    >
                      Hoàn tác
                    </Button>
                  ) : null}
                </div>
              </AdminOnly>
            </div>
          );
        })}
      </div>

      <AdminOnly>
        <Modal
          centered
          className="debt-dialog"
          title={activeItem ? `Xác nhận ${activeItem.participantName} đã đóng` : "Xác nhận đủ đóng"}
          open={Boolean(activeItem)}
          onCancel={() => setActiveItem(null)}
          footer={null}
          destroyOnHidden
        >
          {activeItem ? (
            <Space direction="vertical" size={14} style={{ width: "100%" }}>
              <p className="muted" style={{ margin: 0 }}>
                Số tiền còn thiếu{" "}
                <strong>{formatVnd(activeItem.amountDue - activeItem.amountPaid)}</strong>
              </p>
              <div>
                <label>Ngày đóng</label>
                <DatePicker
                  value={paidDate}
                  onChange={(value) => value && setPaidDate(value)}
                  style={{ width: "100%" }}
                  format="DD/MM/YYYY"
                />
              </div>
              <div>
                <label>Giờ đóng</label>
                <TimePicker
                  value={paidTime}
                  onChange={(value) => value && setPaidTime(value)}
                  style={{ width: "100%" }}
                  format="HH:mm"
                />
              </div>
              <div>
                <label>Ghi chú</label>
                <Input.TextArea
                  rows={3}
                  value={paymentNote}
                  onChange={(event) => setPaymentNote(event.target.value)}
                  placeholder="VD: chuyển khoản, tiền mặt, gộp nhiều trận..."
                />
              </div>
              {submittingId === activeItem.id ? (
                <LogoLoading label="Đang xác nhận tiền..." size="sm" />
              ) : null}
              <Button
                type="primary"
                block
                disabled={submittingId === activeItem.id}
                onClick={() => updatePayment(activeItem, "mark_paid")}
              >
                Xác nhận Đã đóng đủ
              </Button>
            </Space>
          ) : null}
        </Modal>
      </AdminOnly>
    </>
  );
}
