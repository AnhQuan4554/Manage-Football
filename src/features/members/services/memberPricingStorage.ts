import type { createClient } from "@/lib/supabase/server";

type ReadError = { code?: string; message: string };

export const pricingColumns = "member_type, fixed_match_fee";

export function isMissingMemberPricing(error: ReadError | null) {
  return Boolean(
    error &&
    ["42703", "PGRST204"].includes(error.code ?? "") &&
    /\b(member_type|fixed_match_fee)\b/.test(error.message),
  );
}

// Only missing pricing columns permit the legacy query. Auth/network/other
// schema errors must stay visible rather than becoming an empty roster.
export async function readMembersCompatible<T>(
  read: (includePricing: boolean) => PromiseLike<{ data: T; error: ReadError | null }>,
) {
  const result = await read(true);
  if (!isMissingMemberPricing(result.error)) return { ...result, pricingAvailable: !result.error };
  return { ...(await read(false)), pricingAvailable: false };
}

export async function probeMemberPricing(supabase: Awaited<ReturnType<typeof createClient>>) {
  return readMembersCompatible((includePricing) =>
    supabase
      .from("team_members")
      .select(includePricing ? pricingColumns : "id")
      .limit(1),
  );
}
