import Link from "next/link";
import { statisticsLinks } from "@/lib/constants/navigation";

export function StatisticsTabs({
  current,
}: {
  current: "finance" | "expenses" | "matches" | "opponents";
}) {
  const active = {
    finance: "/statistics",
    expenses: "/statistics/expenses",
    matches: "/statistics/matches",
    opponents: "/statistics/opponents",
  }[current];
  return (
    <nav className="statistics-tabs" aria-label="Loại thống kê">
      {statisticsLinks.map(({ href, label, icon: Icon }) => (
        <Link
          key={href}
          href={href}
          prefetch={false}
          aria-current={href === active ? "page" : undefined}
        >
          <Icon />
          {href === "/statistics/opponents" ? (
            <>
              <span className="tab-full">{label}</span>
              <span className="tab-short">Đối đầu</span>
            </>
          ) : (
            label
          )}
        </Link>
      ))}
    </nav>
  );
}
