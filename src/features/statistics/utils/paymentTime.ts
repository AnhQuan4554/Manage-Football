import { APP_TIME_ZONE } from "@/lib/utils/format";

const vietnamTime = new Intl.DateTimeFormat("en-GB", {
  timeZone: APP_TIME_ZONE,
  day: "2-digit",
  month: "2-digit",
  year: "numeric",
  hour: "2-digit",
  minute: "2-digit",
  hourCycle: "h23",
});

export function paymentInputValue(now = Date.now()) {
  const parts = vietnamTime.formatToParts(now - 5 * 60_000);
  const get = (name: Intl.DateTimeFormatPartTypes) =>
    parts.find(({ type }) => type === name)?.value;
  return `${get("year")}-${get("month")}-${get("day")}T${get("hour")}:${get("minute")}`;
}

export function paymentTimestamp(value: string) {
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(value)) return null;
  const timestamp = Date.parse(value + ":00+07:00");
  return Number.isFinite(timestamp) ? new Date(timestamp).toISOString() : null;
}

export function formatPaymentTime(value: string) {
  return vietnamTime.format(Date.parse(value)).replace(", ", " · ");
}

type Payment = { amountDue: number; missingAmount: number; paidAt: string | null };

export function latestPayment(items: Payment[]) {
  const due = items.filter((item) => item.amountDue > 0);
  if (!due.length) return null;
  let latest = -Infinity;
  for (const item of due) {
    if (item.missingAmount > 0 || !item.paidAt) return null;
    latest = Math.max(latest, Date.parse(item.paidAt));
  }
  return Number.isFinite(latest) ? new Date(latest).toISOString() : null;
}
