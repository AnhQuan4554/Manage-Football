import { redirect } from "next/navigation";

export default async function LegacyMatchPaymentPage({
  params,
}: {
  params: Promise<{ matchId: string }>;
}) {
  const { matchId } = await params;
  redirect(`/matches/${encodeURIComponent(matchId)}/payments`);
}
