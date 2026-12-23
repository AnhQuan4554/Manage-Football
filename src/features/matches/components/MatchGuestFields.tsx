"use client";

import { useId } from "react";
import { Button } from "antd";
import { CloseOutlined, PlusOutlined } from "@ant-design/icons";
import type { MatchGuestInput } from "@/features/matches/guestTypes";

export function MatchGuestFields({
  guests,
  onChange,
  disabled = false,
}: {
  guests: MatchGuestInput[];
  onChange: (guests: MatchGuestInput[]) => void;
  disabled?: boolean;
}) {
  const prefix = useId();
  return (
    <div className="match-guest-fields">
      <div className="match-guest-heading">
        <strong>Khách tham gia ({guests.length})</strong>
        <Button
          icon={<PlusOutlined />}
          onClick={() => onChange([...guests, { id: crypto.randomUUID(), name: "" }])}
          disabled={disabled}
        >
          Thêm khách
        </Button>
      </div>
      <p className="muted">
        Khách đóng bằng thành viên thường và được tính vào số người chia tiền.
      </p>
      {guests.map((guest, index) => (
        <div key={guest.id ?? index} className="match-guest-row">
          <label htmlFor={`${prefix}-${index}`}>Tên khách {index + 1}</label>
          <input
            id={`${prefix}-${index}`}
            className="field"
            value={guest.name}
            maxLength={100}
            onChange={(event) =>
              onChange(
                guests.map((item, position) =>
                  position === index ? { ...item, name: event.target.value } : item,
                ),
              )
            }
            placeholder="Nhập tên khách"
            disabled={disabled}
            required
          />
          <Button
            icon={<CloseOutlined />}
            aria-label={`Bỏ khách ${guest.name || index + 1}`}
            onClick={() => onChange(guests.filter((_, position) => position !== index))}
            disabled={disabled}
          />
        </div>
      ))}
    </div>
  );
}
