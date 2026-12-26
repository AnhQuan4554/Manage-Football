"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "antd";
import { EditOutlined } from "@ant-design/icons";
import { useCanManage } from "@/features/auth/components/Permissions";
import { GoalScorersDialog } from "@/features/matches/components/GoalScorersDialog";
import type { MatchGoalScorers } from "@/features/matches/schemas/goalScorers";
import type { AppResponse } from "@/lib/response";

export function MatchGoalScorersSection({
  teamId,
  matchId,
  result,
}: {
  teamId: string;
  matchId: string;
  result: AppResponse<MatchGoalScorers>;
}) {
  const [open, setOpen] = useState(false);
  const router = useRouter();
  const canManage = useCanManage();
  const data = result.data;
  const total = data?.scorers.reduce((sum, row) => sum + row.goals, 0) ?? 0;
  return (
    <section className="surface-card match-goal-scorers-section">
      <div className="match-goal-scorers-heading">
        <div>
          <span className="text-kicker">Kết quả trận đấu</span>
          <h2>Cầu thủ ghi bàn</h2>
        </div>
        {canManage ? (
          <Button icon={<EditOutlined />} onClick={() => setOpen(true)}>
            Cập nhật ghi bàn
          </Button>
        ) : null}
      </div>
      {data?.scorers.length ? (
        <ul className="match-goal-scorers-list">
          {data.scorers.map((scorer) => (
            <li key={scorer.participantId}>
              <span>
                {data.participants.find((row) => row.id === scorer.participantId)?.name ??
                  "Cầu thủ"}
              </span>
              <strong>{scorer.goals} bàn</strong>
            </li>
          ))}
        </ul>
      ) : (
        <p className="muted">
          {result.success
            ? data?.homeScore === 0
              ? "Đội không ghi bàn ở trận này."
              : "Chưa cập nhật cầu thủ ghi bàn."
            : (result.message ?? "Chưa thể tải cầu thủ ghi bàn.")}
        </p>
      )}
      {data && total !== data.homeScore ? (
        <p className={total > data.homeScore ? "goal-scorers-error" : "muted"}>
          {total > data.homeScore
            ? "Số bàn đã gán vượt tỉ số hiện tại. Cần kiểm tra lại ghi bàn."
            : `${data.homeScore - total} bàn chưa gán cầu thủ.`}
        </p>
      ) : null}
      {open ? (
        <GoalScorersDialog
          teamId={teamId}
          matchId={matchId}
          onFinish={() => {
            setOpen(false);
            router.refresh();
          }}
        />
      ) : null}
    </section>
  );
}
