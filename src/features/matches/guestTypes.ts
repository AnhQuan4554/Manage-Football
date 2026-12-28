export type MatchGuestInput = { id?: string; name: string };

export function validateMatchGuests(value: unknown): string | null {
  if (!Array.isArray(value)) return "Danh sách khách không hợp lệ";
  const ids = new Set<string>();
  for (const guest of value) {
    if (
      !guest ||
      typeof guest !== "object" ||
      typeof guest.name !== "string" ||
      !guest.name.trim() ||
      guest.name.trim().length > 100
    ) {
      return "Tên khách phải có từ 1 đến 100 ký tự";
    }
    if (guest.id !== undefined) {
      if (
        typeof guest.id !== "string" ||
        !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(guest.id) ||
        ids.has(guest.id.toLowerCase())
      )
        return "Mã khách không hợp lệ hoặc bị trùng";
      ids.add(guest.id.toLowerCase());
    }
  }
  return null;
}

export function normalizeMatchGuests(guests: MatchGuestInput[]) {
  return guests.map((guest) => ({
    ...(guest.id ? { id: guest.id.toLowerCase() } : {}),
    name: guest.name.trim(),
  }));
}
