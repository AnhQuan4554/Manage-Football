import type { MemberType } from "@/features/members/types";

export type MemberPricingInput = {
  memberType?: MemberType;
  fixedMatchFee?: number | null;
};

export function validateMemberPricing(input: MemberPricingInput, creating = false) {
  if (!input || typeof input !== "object" || Array.isArray(input))
    return "Dữ liệu thành viên không hợp lệ";
  if (input.memberType !== undefined && !["normal", "student"].includes(input.memberType)) {
    return "Loại thành viên không hợp lệ";
  }
  if (
    input.fixedMatchFee !== undefined &&
    input.fixedMatchFee !== null &&
    (!Number.isSafeInteger(input.fixedMatchFee) ||
      input.fixedMatchFee < 0 ||
      input.fixedMatchFee > 999999999999)
  ) {
    return "Mức đóng cố định phải là số tiền nguyên không âm";
  }
  if (input.memberType === "student" && input.fixedMatchFee == null) {
    return "Vui lòng nhập mức đóng cố định cho sinh viên";
  }
  if (
    (input.memberType === "normal" || (creating && input.memberType === undefined)) &&
    input.fixedMatchFee != null
  ) {
    return "Chỉ sinh viên có mức đóng cố định";
  }
  if (!creating && input.memberType === undefined && input.fixedMatchFee !== undefined) {
    return "Cần gửi loại thành viên cùng mức đóng cố định";
  }
  return null;
}
