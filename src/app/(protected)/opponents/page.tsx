import { redirect } from "next/navigation";

export default async function OpponentsPage({
  searchParams,
}: {
  searchParams?: Promise<{ q?: string | string[] }>;
}) {
  const resolvedSearchParams = (await searchParams) ?? {};
  const query = Array.isArray(resolvedSearchParams.q)
    ? (resolvedSearchParams.q[0] ?? "")
    : (resolvedSearchParams.q ?? "");
  const search = query ? `?${new URLSearchParams({ q: query }).toString()}` : "";
  redirect(`/statistics/opponents${search}`);
}
