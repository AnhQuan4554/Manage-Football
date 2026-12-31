import { TeamOutlined } from "@ant-design/icons";
import { AdminLink } from "@/features/auth/components/AdminLink";
import { MatchCardInfo } from "@/features/matches/components/MatchSummaryCard";
import {
  matchOutcome,
  resultLabels,
  weeklyForm,
  type PlayedMatch,
} from "@/features/statistics/utils/form";
import { formatDateShort } from "@/lib/utils/format";
import { ScorerTable } from "@/features/statistics/components/ScorerTable";
import type { RecentMatch } from "@/features/statistics/utils/recentGoals";

export function MatchStatistics({
  matches,
  today,
  recent = [],
}: {
  matches: PlayedMatch[];
  today: string;
  recent?: RecentMatch[] | null;
}) {
  const { weeks, counts } = weeklyForm(matches, today);
  const total = counts.win + counts.draw + counts.loss;

  return (
    <>
      <section className="surface-card form-dashboard">
        <div className="form-heading">
          <h2>Phong độ 5 tuần gần đây</h2>
          <span>{total} trận đã đá</span>
        </div>
        <div className="form-totals">
          {(["win", "draw", "loss"] as const).map((key) => (
            <span key={key} data-result={key}>
              <strong>{counts[key]}</strong>
              {resultLabels[key]}
            </span>
          ))}
          <span>
            <strong>{total ? Math.round((counts.win * 100) / total) + "%" : "—"}</strong>Tỉ lệ thắng
          </span>
        </div>
        <div className="form-weeks">
          {weeks.map((week) => (
            <div className="form-week" key={week.tuesday}>
              {week.matches.length ? (
                week.matches.map((match) => {
                  const result = matchOutcome(match);
                  return (
                    <AdminLink
                      href={`/matches/${match.id}`}
                      key={match.id}
                      data-result={result}
                      title={`${match.opponentName} · ${resultLabels[result]}`}
                    >
                      <time dateTime={match.date}>{formatDateShort(match.date)}</time>
                      <strong>{`${match.homeScore}–${match.awayScore}`}</strong>
                      {resultLabels[result]}
                    </AdminLink>
                  );
                })
              ) : (
                <span>
                  <time dateTime={week.tuesday}>{formatDateShort(week.tuesday)}</time>
                  <strong>—</strong>
                  {week.tuesday >= today ? "Chưa đá" : "Nghỉ"}
                </span>
              )}
            </div>
          ))}
        </div>
      </section>
      <ScorerTable matches={recent} />
      <section className="match-history">
        <div className="form-heading">
          <h2>Trận đã đá</h2>
          <span>{matches.length} trận</span>
        </div>
        {matches.length ? (
          <div className="matches-grid">
            {matches.map((match) => {
              const result = matchOutcome(match);
              return (
                <AdminLink
                  key={match.id}
                  href={`/matches/${match.id}`}
                  fallback="article"
                  className="surface match-card result-card"
                  data-result={result}
                >
                  <MatchCardInfo match={match}>
                    <span className="result-label">{resultLabels[result]}</span>
                  </MatchCardInfo>
                  <span className="match-card-count">
                    <TeamOutlined /> {match.participantCount} tham gia
                  </span>
                </AdminLink>
              );
            })}
          </div>
        ) : (
          <p className="surface-card muted">Đội chưa có trận nào đã đá.</p>
        )}
      </section>
    </>
  );
}
