import Link from "next/link";
import { statisticsLinks } from "@/lib/constants/navigation";

export function StatisticsTabs({ current }: { current: "finance" | "matches" }) {
  const active = current === "finance" ? "/statistics" : "/statistics/matches";
  return (
    <nav className="statistics-tabs" aria-label="Loại thống kê">
      {statisticsLinks.map(({ href, label, icon: Icon }) => (
        <Link
          key={href}
          href={href}
          prefetch={false}
          aria-current={href === active ? "page" : undefined}
        >
          <Icon /> {label}
        </Link>
      ))}
    </nav>
  );
}
