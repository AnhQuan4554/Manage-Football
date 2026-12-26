import { Button, Modal } from "antd";
import { StopOutlined } from "@ant-design/icons";
import { AdminOnly } from "@/features/auth/components/Permissions";
import { groupDebt, monthLabel, type DebtRow } from "@/features/statistics/utils/debt";
import type { RecentMatch } from "@/features/statistics/utils/recentGoals";
import { formatDateShort, formatVnd } from "@/lib/utils/format";

export function PersonalStatistics({
  row,
  recent,
  onClose,
  onPay,
}: {
  row: DebtRow;
  recent: RecentMatch[] | null;
  onClose: () => void;
  onPay: () => void;
}) {
  const months = groupDebt(row.matches);
  return (
    <Modal
      open
      centered
      className="debt-dialog"
      title={row.name}
      footer={null}
      onCancel={onClose}
      width={560}
    >
      <div className="personal-stats">
        <div className="personal-report">
          <h3>Bàn thắng 3 trận gần nhất</h3>
          <ul className="recent-player-games">
            {recent?.slice(0, 3).map((match) => {
              const player = match.players.find((p) => p.id === row.memberId);
              return (
                <li key={match.id}>
                  <time dateTime={match.date}>{formatDateShort(match.date)}</time>
                  <span>vs {match.opponentName}</span>
                  {!player ? (
                    <span
                      className="missed-match"
                      role="img"
                      title="Không tham gia"
                      aria-label="Không tham gia"
                    >
                      <StopOutlined />
                    </span>
                  ) : player.goals === null ? (
                    <span title="Chưa cập nhật đủ ghi bàn" aria-label="Chưa cập nhật đủ ghi bàn" />
                  ) : (
                    <strong>{player.goals} bàn</strong>
                  )}
                </li>
              );
            })}
          </ul>
          {!recent?.length && (
            <small className="muted">
              {recent === null ? "Không tải được lịch sử trận." : "Đội chưa có trận đã đá."}
            </small>
          )}
          {recent?.some((m) =>
            m.players.some((p) => p.id === row.memberId && p.goals === null),
          ) && <small className="muted">Ô trống là trận chưa cập nhật đủ ghi bàn.</small>}
          <div className="debt-total">
            <span>Tổng còn thiếu</span>
            <strong>{formatVnd(row.missingAmount)}</strong>
          </div>
          {months.length > 0 && (
            <div className="stats-table-scroll">
              <table className="stats-table personal-debt-table" aria-label="Công nợ theo tháng">
                <thead>
                  <tr>
                    <th>Tháng</th>
                    <th>Tiền bóng</th>
                    <th>Khoản khác</th>
                    <th>Còn thiếu</th>
                  </tr>
                </thead>
                <tbody>
                  {months.map((m) => (
                    <tr key={m.month}>
                      <th scope="row">{monthLabel(m.month)}</th>
                      <td>
                        <span className="debt-category">Tiền bóng</span>
                        {formatVnd(m.match)}
                      </td>
                      <td>
                        <span className="debt-category">Khoản khác</span>
                        {formatVnd(m.expense)}
                      </td>
                      <td>
                        <strong>{formatVnd(m.total)}</strong>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
        {months.length > 0 && (
          <AdminOnly>
            <Button type="primary" block onClick={onPay}>
              Đóng đủ tất cả
            </Button>
          </AdminOnly>
        )}
      </div>
    </Modal>
  );
}
