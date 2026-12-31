"use client";

import { Button, Empty, Input } from "antd";
import { ArrowRightOutlined, SearchOutlined, TeamOutlined } from "@ant-design/icons";
import { AdminLink } from "@/features/auth/components/AdminLink";
import { AdminOnly } from "@/features/auth/components/Permissions";
import type { Opponent } from "@/features/opponents/types";
import { resultLabels } from "@/features/statistics/utils/form";

function FootballIcon({ size = 20 }: { size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.5"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
    >
      <circle cx="12" cy="12" r="9.5" />
      <path d="m12 7 4.75 3.5L14.9 16H9.1l-1.85-5.5L12 7Z" fill="currentColor" />
      <path d="M12 7V2.5m4.75 8L21 8m-6.1 8 2.85 3.5M9.1 16l-2.85 3.5m1-9L3 8" />
    </svg>
  );
}

function GoalNetIcon() {
  return (
    <svg
      width="20"
      height="20"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.5"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
    >
      <path d="M3 20V5h18v15M2 20h20" />
      <path d="M7.5 5v15M12 5v15m4.5-15v15M3 10h18M3 15h18" opacity="0.4" />
      <circle cx="16.5" cy="16" r="3.5" fill="var(--surface)" />
      <path
        d="m16.5 14.5 1.4 1-0.5 1.6h-1.8l-0.5-1.6 1.4-1Z"
        fill="currentColor"
        strokeWidth="0.5"
      />
    </svg>
  );
}

function formatDateTime(value: string) {
  return new Intl.DateTimeFormat("vi-VN", {
    timeZone: "Asia/Ho_Chi_Minh",
    dateStyle: "medium",
    timeStyle: "short",
  }).format(new Date(value));
}

type OpponentsListSectionProps = {
  opponents: Opponent[];
  query: string;
  errorMessage?: string;
};

export function OpponentsListSection({
  opponents,
  query,
  errorMessage,
}: OpponentsListSectionProps) {
  const played = opponents.reduce((sum, item) => sum + item.playedCount, 0);
  const wins = opponents.reduce((sum, item) => sum + item.wins, 0);
  return (
    <>
      <section className="surface-card">
        <form action="/statistics/opponents" method="get" className="opponents-search">
          <Input
            name="q"
            aria-label="Tìm theo tên đối thủ"
            prefix={<SearchOutlined />}
            placeholder="Tìm theo tên đối thủ..."
            defaultValue={query}
            allowClear
          />
          <Button type="primary" htmlType="submit">
            Tìm
          </Button>
        </form>
      </section>

      {errorMessage ? (
        <p className="muted" role="alert">
          {errorMessage}
        </p>
      ) : (
        <>
          <div className="opponents-overview" aria-label="Tổng quan đối đầu">
            <div>
              <span>Đối thủ{query.trim() ? " tìm thấy" : " đã lưu"}</span>
              <strong>{opponents.length}</strong>
            </div>
            <div>
              <span>Trận đã đá</span>
              <strong>{played}</strong>
            </div>
            <div>
              <span>Trận thắng</span>
              <strong className="opponent-win-text">{wins}</strong>
            </div>
          </div>
          <p className="muted opponents-hint">
            Thống kê theo góc nhìn đội mình, chỉ tính các trận đã đá.
          </p>
          {opponents.length ? (
            <div className="opponents-grid">
              {opponents.map((opponent) => {
                const latest = opponent.latestResult;
                return (
                  <article
                    key={opponent.id}
                    className={`surface-card opponent-card opponent-card--${latest?.outcome ?? "pending"}`}
                  >
                    <div className="opponent-card-heading">
                      <span className="opponent-avatar">
                        <TeamOutlined />
                      </span>
                      <div className="opponent-identity">
                        <h2>{opponent.name}</h2>
                        <span className="muted">
                          {opponent.playedCount} trận đã đá
                          {opponent.upcomingCount
                            ? ` · ${opponent.upcomingCount} trận chưa đá`
                            : ""}
                        </span>
                      </div>
                    </div>
                    <div className="opponent-results" aria-label="Thành tích đối đầu">
                      <div className="opponent-result--win">
                        <strong>{opponent.wins}</strong>
                        <span>Thắng</span>
                      </div>
                      <div className="opponent-result--draw">
                        <strong>{opponent.draws}</strong>
                        <span>Hòa</span>
                      </div>
                      <div className="opponent-result--loss">
                        <strong>{opponent.losses}</strong>
                        <span>Thua</span>
                      </div>
                    </div>
                    <div className="opponent-goals" aria-label="Tổng bàn ghi và bàn thua">
                      <div className="opponent-goals-heading">
                        <FootballIcon size={16} />
                        <span>Tổng bàn đối đầu</span>
                      </div>
                      <div className="opponent-goals-stats">
                        <div className="opponent-goal--for">
                          <span className="opponent-goal-icon" aria-hidden="true">
                            <FootballIcon />
                          </span>
                          <div className="opponent-goal-content">
                            <span>Bàn ghi</span>
                            <strong>
                              {opponent.goalsFor}
                              <small> bàn</small>
                            </strong>
                          </div>
                        </div>
                        <div className="opponent-goal--against">
                          <span className="opponent-goal-icon" aria-hidden="true">
                            <GoalNetIcon />
                          </span>
                          <div className="opponent-goal-content">
                            <span>Bàn thua</span>
                            <strong>
                              {opponent.goalsAgainst}
                              <small> bàn</small>
                            </strong>
                          </div>
                        </div>
                      </div>
                    </div>
                    {latest ? (
                      <AdminLink
                        href={`/matches/${latest.matchId}`}
                        fallback="div"
                        className="opponent-latest"
                      >
                        <div>
                          <span className="text-kicker">Trận gần nhất</span>
                          <span className="muted">{formatDateTime(latest.playedAt)}</span>
                        </div>
                        <span className={`opponent-outcome opponent-outcome--${latest.outcome}`}>
                          {resultLabels[latest.outcome]}{" "}
                          <strong>
                            {latest.homeScore}–{latest.awayScore}
                          </strong>
                        </span>
                        <AdminOnly>
                          <ArrowRightOutlined />
                        </AdminOnly>
                      </AdminLink>
                    ) : (
                      <p className="muted opponent-no-result">Chưa có kết quả đối đầu.</p>
                    )}
                    <div className="opponent-contact">
                      {opponent.phone ? (
                        <a href={`tel:${opponent.phone.replace(/[^+\d]/g, "")}`}>
                          Số đối: {opponent.phone}
                        </a>
                      ) : (
                        <span className="muted">Chưa có số điện thoại</span>
                      )}
                    </div>
                  </article>
                );
              })}
            </div>
          ) : (
            <section className="surface-card">
              <Empty
                description={
                  query.trim() ? "Không tìm thấy đối thủ phù hợp." : "Chưa có đối thủ nào được lưu."
                }
              />
            </section>
          )}
        </>
      )}
    </>
  );
}
