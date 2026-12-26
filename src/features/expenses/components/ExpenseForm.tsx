"use client";

import { useRef, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { Alert, Button } from "antd";
import { LogoLoading } from "@/components/common/LogoLoading";
import { MoneyInput } from "@/components/common/MoneyInput";
import { ParticipantFields } from "@/features/matches/components/ParticipantFields";
import type { MatchGuestInput } from "@/features/matches/guestTypes";
import type { TeamMember } from "@/features/members/types";
import { equalShare, parseExpense } from "@/features/expenses/expenseInput";
import type { AppResponse } from "@/lib/response";
import { formatVnd, parseMoneyInput } from "@/lib/utils/format";

export function ExpenseForm({
  teamId,
  members,
  today,
}: {
  teamId: string;
  members: TeamMember[];
  today: string;
}) {
  const router = useRouter();
  const [title, setTitle] = useState("");
  const [date, setDate] = useState(today);
  const [cost, setCost] = useState("");
  const [note, setNote] = useState("");
  const [selected, setSelected] = useState(() =>
    members.filter((m) => m.isRegular).map((m) => m.id),
  );
  const [guests, setGuests] = useState<MatchGuestInput[]>([]);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const request = useRef<{ key: string; id: string } | null>(null);
  const totalAmount = parseMoneyInput(cost);
  const people = [...selected, ...guests.map((guest) => guest.id!)];
  const rate = people.length && totalAmount ? equalShare(totalAmount, people) : 0;
  const rounded = rate * people.length - totalAmount;

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (pending) return;
    const fields = { title, date, totalAmount, note, participantMemberIds: selected, guests };
    const key = JSON.stringify(fields);
    if (request.current?.key !== key) request.current = { key, id: crypto.randomUUID() };
    const validated = parseExpense({ ...fields, id: request.current.id });
    if (!validated.data) return setError(validated.message ?? "Kiểm tra lại thông tin.");
    setPending(true);
    setError("");
    try {
      const response = await fetch(`/api/teams/${teamId}/expenses`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(validated.data),
      });
      const payload = (await response.json()) as AppResponse<{ id: string }>;
      if (!response.ok || !payload.data || !payload.success)
        throw new Error(payload.message ?? "Không thể tạo khoản thu.");
      router.replace("/statistics/expenses/" + payload.data.id);
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Không thể kết nối. Vui lòng thử lại.");
      setPending(false);
    }
  }

  return (
    <form className="match-form-shell expense-form" onSubmit={submit} aria-busy={pending}>
      <section className="surface-card match-form-section">
        <label htmlFor="expense-title">Tên khoản thu</label>
        <input
          className="field"
          id="expense-title"
          placeholder="Liên hoan cuối năm, nước sau trận…"
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          maxLength={120}
          disabled={pending}
          required
        />
        <div className="match-form-grid">
          <div>
            <label htmlFor="expense-date">Ngày tổ chức</label>
            <input
              className="field"
              id="expense-date"
              type="date"
              value={date}
              onChange={(e) => setDate(e.target.value)}
              disabled={pending}
              required
            />
          </div>
          <div>
            <label htmlFor="expense-amount">Tổng tiền (đ)</label>
            <MoneyInput
              id="expense-amount"
              thousands
              className="field"
              value={cost}
              onChange={setCost}
              placeholder="500.000"
              aria-describedby="expense-help"
              disabled={pending}
              required
            />
            <small id="expense-help" className="muted">
              Gõ 500 để nhập 500.000 đ.
            </small>
          </div>
        </div>
        <label htmlFor="expense-note">Ghi chú</label>
        <textarea
          id="expense-note"
          className="field"
          rows={2}
          maxLength={1000}
          disabled={pending}
          value={note}
          onChange={(e) => setNote(e.target.value)}
        />
      </section>
      <ParticipantFields
        mode="expense"
        memberOptions={members}
        participantMemberIds={selected}
        setParticipantMemberIds={setSelected}
        guests={guests}
        setGuests={setGuests}
        pending={pending}
      />
      <section className="surface-card expense-preview" aria-live="polite">
        <div>
          <span>{people.length} người · Chia đều</span>
          <strong>{rate ? formatVnd(rate) + " / người" : "—"}</strong>
        </div>
        <small>Thành viên, sinh viên và khách đóng bằng nhau.</small>
        {rounded > 0 && (
          <small>
            Làm tròn lên 1.000 đ mỗi người. Tổng thu {formatVnd(rate * people.length)}, dư{" "}
            {formatVnd(rounded)}.
          </small>
        )}
      </section>
      {error && <Alert type="error" showIcon message={error} />}
      {pending && <LogoLoading label="Đang tạo khoản thu..." size="sm" />}
      <Button
        htmlType="submit"
        type="primary"
        block
        disabled={pending || !rate || !title.trim() || !date}
      >
        Tạo và chia tiền
      </Button>
    </form>
  );
}
