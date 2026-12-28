import {
  normalizeMatchGuests,
  validateMatchGuests,
  type MatchGuestInput,
} from "@/features/matches/guestTypes";
import { isUuid } from "@/features/matches/schemas/goalScorers";
import { calculateMatchCharges } from "@/features/matches/utils/split";
import { fail, ok, type AppResponse } from "@/lib/response";

export type ExpenseInput = {
  id: string;
  title: string;
  date: string;
  note: string;
  totalAmount: number;
  participantMemberIds: string[];
  guests: MatchGuestInput[];
};

export function equalShare(total: number, ids: string[]) {
  // Same rounding as pitch fees, without applying student prices.
  return calculateMatchCharges(
    total,
    ids.map((id) => ({ id, fixedFee: null })),
  ).perHead;
}

export function parseExpense(value: unknown): AppResponse<ExpenseInput> {
  if (!value || typeof value !== "object") return fail("INVALID_INPUT", "Khoản thu không hợp lệ.");
  const { id, title, date, note, totalAmount, participantMemberIds, guests } =
    value as ExpenseInput;
  if (
    typeof id !== "string" ||
    !isUuid(id) ||
    typeof title !== "string" ||
    !title.trim() ||
    title.trim().length > 120 ||
    typeof note !== "string" ||
    note.length > 1000
  )
    return fail("INVALID_DETAILS", "Kiểm tra lại tên khoản thu và ghi chú.");
  if (
    typeof date !== "string" ||
    !/^\d{4}-\d{2}-\d{2}$/.test(date) ||
    !Number.isFinite(Date.parse(date)) ||
    new Date(date).toISOString().slice(0, 10) !== date
  )
    return fail("INVALID_DATE", "Ngày tổ chức không hợp lệ.");
  if (!Number.isSafeInteger(totalAmount) || totalAmount <= 0 || totalAmount > 999999999000)
    return fail("INVALID_AMOUNT", "Tổng tiền phải là số nguyên dương hợp lệ.");
  if (
    !Array.isArray(participantMemberIds) ||
    participantMemberIds.some((id) => typeof id !== "string" || !isUuid(id))
  )
    return fail("INVALID_MEMBERS", "Danh sách thành viên không hợp lệ.");
  const error = validateMatchGuests(guests);
  if (error) return fail("INVALID_GUESTS", error);
  const members = participantMemberIds.map((id) => id.toLowerCase());
  const people = [...members, ...guests.map((guest) => guest.id?.toLowerCase())];
  if (!people.length || people.includes(undefined) || new Set(people).size !== people.length)
    return fail("INVALID_PEOPLE", "Chọn ít nhất một người và không chọn trùng.");
  return ok({
    id,
    title: title.trim(),
    date,
    note: note.trim(),
    totalAmount,
    participantMemberIds: members,
    guests: normalizeMatchGuests(guests),
  });
}
