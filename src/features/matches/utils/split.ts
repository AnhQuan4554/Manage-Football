export type SplitPerson = { id: string; fixedFee: number | null };

export function calculateMatchCharges(total: number, people: SplitPerson[], roundingStep = 1000) {
  if (!Number.isSafeInteger(total) || total < 0) throw new Error("Tổng tiền trận không hợp lệ");
  if (!Number.isSafeInteger(roundingStep) || roundingStep <= 0)
    throw new Error("Mức làm tròn không hợp lệ");
  if (!people.length) throw new Error("Cần ít nhất một người tham gia để chia tiền");
  if (new Set(people.map((person) => person.id)).size !== people.length)
    throw new Error("Danh sách chia tiền bị trùng");
  let fixedTotal = 0;
  let normalCount = 0;
  for (const person of people) {
    if (person.fixedFee === null) normalCount += 1;
    else {
      if (!Number.isSafeInteger(person.fixedFee) || person.fixedFee < 0)
        throw new Error("Mức đóng sinh viên không hợp lệ");
      fixedTotal += person.fixedFee;
    }
  }
  if (fixedTotal > total)
    throw new Error("Tổng mức đóng sinh viên lớn hơn tổng tiền trận. Vui lòng kiểm tra lại.");
  const remaining = total - fixedTotal;
  if (!normalCount && remaining > 0)
    throw new Error("Còn tiền chưa phân bổ nhưng chưa có thành viên thường hoặc khách để chia.");
  // Keep the existing equal, rounded-up rate for normal members and guests.
  const perHead = normalCount
    ? Math.ceil(remaining / normalCount / roundingStep) * roundingStep
    : 0;
  return {
    fixedTotal,
    normalCount,
    perHead,
    amounts: people.map((person) => person.fixedFee ?? perHead),
  };
}
