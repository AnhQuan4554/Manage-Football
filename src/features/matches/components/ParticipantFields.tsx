"use client";

import { Button, Checkbox, Tag } from "antd";
import type { Dispatch, SetStateAction } from "react";
import type { TeamMember } from "@/features/members/types";
import type { MatchGuestInput } from "@/features/matches/guestTypes";
import { MatchGuestFields } from "@/features/matches/components/MatchGuestFields";

function displayMemberName(member: TeamMember) {
  return member.nickname?.trim() || member.fullName;
}

export function ParticipantFields({
  memberOptions,
  participantMemberIds,
  setParticipantMemberIds,
  guests,
  setGuests,
  pending,
  mode,
}: {
  memberOptions: TeamMember[];
  participantMemberIds: string[];
  setParticipantMemberIds: Dispatch<SetStateAction<string[]>>;
  guests: MatchGuestInput[];
  setGuests: (guests: MatchGuestInput[]) => void;
  pending: boolean;
  mode: "create" | "edit" | "expense";
}) {
  function toggleParticipant(memberId: string, checked: boolean) {
    setParticipantMemberIds((current) =>
      checked
        ? Array.from(new Set([...current, memberId]))
        : current.filter((id) => id !== memberId),
    );
  }

  return (
    <section className="surface-card match-form-section participant-fields">
      <div className="match-form-section-head">
        <div>
          <p className="text-kicker">Thành viên tham gia</p>
          <strong>
            {mode === "expense"
              ? "Chọn người cùng chia tiền"
              : mode === "edit"
                ? "Chọn người đã đá trận này"
                : "Chọn người dự kiến tham gia"}
          </strong>
        </div>
        <Tag className="match-form-count">{participantMemberIds.length + guests.length} người</Tag>
      </div>
      {mode === "create" && (
        <p className="match-selection-note muted">
          Chỉ thành viên đang hoạt động và thường xuyên đá được chọn sẵn. Bạn có thể thay đổi danh
          sách riêng cho trận này.
        </p>
      )}
      <div className="match-participant-actions">
        <Button
          size="small"
          disabled={pending}
          onClick={() => setParticipantMemberIds(memberOptions.map((member) => member.id))}
        >
          Chọn tất cả
        </Button>
        <Button size="small" disabled={pending} onClick={() => setParticipantMemberIds([])}>
          Bỏ chọn
        </Button>
      </div>
      <div className="match-participant-grid">
        {memberOptions.map((member) => (
          <Checkbox
            key={member.id}
            className="match-participant-option"
            disabled={pending}
            checked={participantMemberIds.includes(member.id)}
            onChange={(event) => toggleParticipant(member.id, event.target.checked)}
          >
            <span>
              <strong>{displayMemberName(member)}</strong>
              <small>
                #{member.shirtNumber ?? "--"}
                {displayMemberName(member) !== member.fullName && <> · {member.fullName}</>}
                {member.memberType === "student" ? " · Sinh viên" : ""}
              </small>
            </span>
          </Checkbox>
        ))}
      </div>
      {!memberOptions.length ? (
        <p className="muted" style={{ margin: 0 }}>
          Chưa có thành viên đang hoạt động để chọn.
        </p>
      ) : null}
      <MatchGuestFields guests={guests} onChange={setGuests} disabled={pending} />
    </section>
  );
}
