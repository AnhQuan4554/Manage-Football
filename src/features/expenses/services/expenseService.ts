import { createClient } from "@/lib/supabase/server";
import { fail, ok } from "@/lib/response";
import { isUuid } from "@/features/matches/schemas/goalScorers";
import { equalShare, parseExpense } from "@/features/expenses/expenseInput";

// Only publish a draft after all charges exist. An ambiguous network response can
// be retried with the same request id without creating another payable collection.
export async function createExpense(teamId: string, body: unknown) {
  if (!isUuid(teamId)) return fail("INVALID_TEAM", "Mã đội không hợp lệ.");
  const parsed = parseExpense(body);
  if (!parsed.data) return fail(parsed.error ?? "INVALID_INPUT", parsed.message);
  const { id, title, date, note, totalAmount, participantMemberIds, guests } = parsed.data;
  const db = await createClient();
  const memberResult = participantMemberIds.length
    ? await db
        .from("team_members")
        .select("id, full_name, nickname")
        .eq("team_id", teamId)
        .eq("status", "active")
        .in("id", participantMemberIds)
    : { data: [], error: null };
  if (memberResult.error || memberResult.data?.length !== participantMemberIds.length) {
    return fail("INVALID_MEMBERS", "Có thành viên không còn hoạt động hoặc không thuộc đội.");
  }
  const people = [
    ...memberResult.data.map((m) => ({
      membership_id: m.id as string,
      guest_id: null,
      participant_name: m.nickname?.trim() || m.full_name || "Thành viên",
    })),
    ...guests.map((guest) => ({
      membership_id: null,
      guest_id: guest.id!,
      participant_name: guest.name,
    })),
  ];
  const rate = equalShare(
    totalAmount,
    people.map((p) => p.membership_id ?? p.guest_id!),
  );
  const draft = await db.from("collections").insert({
    id,
    team_id: teamId,
    type: "party",
    title,
    total_amount: totalAmount,
    status: "draft",
    rounding_step: 1000,
    note: note || null,
    due_date: date,
  });
  let hasItems = false;
  if (draft.error) {
    if (draft.error.code !== "23505")
      return fail("CREATE_FAILED", "Không thể tạo khoản thu. Vui lòng thử lại.");
    const { data: existing } = await db
      .from("collections")
      .select("id,status,note,collection_items(membership_id,guest_id,amount_due)")
      .eq("id", id)
      .eq("team_id", teamId)
      .eq("type", "party")
      .is("match_id", null)
      .eq("title", title)
      .eq("due_date", date)
      .eq("total_amount", totalAmount)
      .maybeSingle();
    if (!existing || existing.status === "cancelled" || existing.note !== (note || null))
      return fail("REQUEST_CONFLICT", "Thông tin khoản thu đã thay đổi. Vui lòng kiểm tra lại.");
    hasItems = existing.collection_items.length > 0;
    if (
      hasItems &&
      (existing.collection_items.length !== people.length ||
        !people.every((p) =>
          existing.collection_items.some(
            (item) =>
              item.membership_id === p.membership_id &&
              item.guest_id === p.guest_id &&
              Number(item.amount_due) === rate,
          ),
        ))
    )
      return fail("REQUEST_CONFLICT", "Danh sách chia tiền đã thay đổi. Vui lòng kiểm tra lại.");
    if (existing.status !== "draft") {
      if (!hasItems) return fail("EMPTY_COLLECTION", "Khoản thu chưa có người tham gia.");
      return ok({ id });
    }
  }
  if (!hasItems) {
    if (guests.length) {
      const result = await db.from("guest_players").insert(
        guests.map((guest) => ({
          id: guest.id,
          name: guest.name,
          team_id: teamId,
        })),
      );
      if (result.error) {
        if (!draft.error || result.error.code !== "23505")
          return fail("GUEST_FAILED", "Chưa tạo được khách. Khoản này chưa được tính vào công nợ.");
        // A previous attempt may have saved this batch before a network interruption.
        const saved = await db
          .from("guest_players")
          .select("id,name")
          .eq("team_id", teamId)
          .in(
            "id",
            guests.map((g) => g.id!),
          );
        if (
          !saved.data ||
          guests.some((g) => !saved.data.some((item) => item.id === g.id && item.name === g.name))
        )
          return fail(
            "GUEST_CONFLICT",
            "Khách không khớp với lần tạo trước. Vui lòng kiểm tra lại.",
          );
      }
    }
    // The first item uses the request UUID as its primary key. A concurrent
    // retry cannot append a second batch, since the whole insert is atomic.
    const { error } = await db.from("collection_items").insert(
      people.map((person, index) => ({
        id: index === 0 ? id : crypto.randomUUID(),
        ...person,
        collection_id: id,
        amount_due: rate,
        amount_paid: 0,
        status: "unpaid",
        chargeable: true,
      })),
    );
    if (error)
      return fail(
        "SPLIT_FAILED",
        "Chưa xác nhận được danh sách chia tiền. Hãy thử lại với nội dung hiện tại.",
      );
  }
  const opened = await db
    .from("collections")
    .update({ status: "open" })
    .eq("team_id", teamId)
    .eq("id", id)
    .eq("type", "party")
    .eq("status", "draft")
    .is("match_id", null)
    .select("id")
    .single();
  if (opened.error)
    return fail(
      "PUBLISH_FAILED",
      "Chưa xác nhận được khoản thu. Hãy thử lại với nội dung hiện tại.",
    );
  return ok({ id }, "Đã tạo khoản thu.");
}
