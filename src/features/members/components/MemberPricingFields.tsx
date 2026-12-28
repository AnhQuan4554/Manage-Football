"use client";

import { useState } from "react";
import { Select } from "antd";
import { DownOutlined } from "@ant-design/icons";
import { MoneyInput } from "@/components/common/MoneyInput";
import type { MemberType } from "@/features/members/types";
import { normalizeMoneyInput } from "@/lib/utils/format";

export function MemberPricingFields({
  memberType = "normal",
  fixedMatchFee = null,
  disabled = false,
}: {
  memberType?: MemberType;
  fixedMatchFee?: number | null;
  disabled?: boolean;
}) {
  const [type, setType] = useState(memberType);
  const [fee, setFee] = useState(normalizeMoneyInput(fixedMatchFee ?? ""));

  return (
    <div className="member-pricing-fields">
      <label htmlFor="memberType">Loại thành viên</label>
      <input type="hidden" name="memberType" value={type} />
      <Select<MemberType>
        id="memberType"
        className="member-type-select"
        suffixIcon={<DownOutlined />}
        value={type}
        onChange={setType}
        disabled={disabled}
        options={[
          { value: "normal", label: "Thành viên thường" },
          { value: "student", label: "Sinh viên" },
        ]}
      />
      {type === "student" ? (
        <>
          <label htmlFor="fixedMatchFee">Mức đóng cố định mỗi trận (đ)</label>
          <MoneyInput
            id="fixedMatchFee"
            name="fixedMatchFee"
            className="field"
            value={fee}
            onChange={setFee}
            placeholder="50.000"
            required
            disabled={disabled}
            aria-describedby="member-pricing-help"
          />
          <p id="member-pricing-help" className="muted">
            Sinh viên chỉ đóng mức này khi tham gia. Phần còn lại chia đều cho thành viên thường và
            khách.
          </p>
        </>
      ) : null}
    </div>
  );
}
