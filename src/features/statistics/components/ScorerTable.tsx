import { AdminLink } from "@/features/auth/components/AdminLink";
import { scorerRows, type RecentMatch } from "@/features/statistics/utils/recentGoals";
import { formatDateShort } from "@/lib/utils/format";

export function ScorerTable({ matches }: { matches: RecentMatch[] | null }) {
  const rows = scorerRows(matches ?? []);
  return (
    <section className="surface-card form-dashboard">
      <div className="form-heading">
        <h2>Cầu thủ ghi bàn trong 5 trận gần nhất</h2>
      </div>
      {matches === null ? (
        <p className="muted">Chưa thể tải danh sách trận đấu.</p>
      ) : (
        <div className="stats-table-scroll">
          <table className="stats-table scorer-table">
            <thead>
              <tr>
                <th scope="col">Cầu thủ</th>
                {matches.map((match) => (
                  <th key={match.id} scope="col">
                    <AdminLink
                      href={`/matches/${match.id}`}
                      title={match.opponentName}
                      aria-label={formatDateShort(match.date) + " gặp " + match.opponentName}
                    >
                      {formatDateShort(match.date)}
                      <small>{match.opponentName}</small>
                    </AdminLink>
                  </th>
                ))}
                <th scope="col">Tổng</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => (
                <tr key={row.id}>
                  <th scope="row">{row.name}</th>
                  {row.goals.map((count, i) => (
                    <td key={matches[i].id}>{count}</td>
                  ))}
                  <td>
                    <strong>{row.total}</strong>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
