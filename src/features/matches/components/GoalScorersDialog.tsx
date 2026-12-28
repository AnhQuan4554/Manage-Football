"use client";

import { useEffect, useState } from "react";
import { Button, InputNumber, Modal, Radio, Select, message } from "antd";
import { LogoLoading } from "@/components/common/LogoLoading";
import type { MatchGoalScorers } from "@/features/matches/schemas/goalScorers";
import type { AppResponse } from "@/lib/response";

type Draft = { participantId: string; goals: number | null; custom: boolean };
type Props = { teamId: string; matchId: string; afterPayment?: boolean; onFinish: () => void };

export function GoalScorersDialog({ teamId, matchId, afterPayment = false, onFinish }: Props) {
  const [data, setData] = useState<MatchGoalScorers | null>(null);
  const [drafts, setDrafts] = useState<Draft[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [retry, setRetry] = useState(0);
  const endpoint = `/api/teams/${teamId}/matches/${matchId}/goal-scorers`;

  useEffect(() => {
    const controller = new AbortController();
    async function load() {
      setLoading(true);
      setError(null);
      try {
        const response = await fetch(endpoint, { signal: controller.signal, cache: "no-store" });
        const payload = (await response.json()) as AppResponse<MatchGoalScorers>;
        if (!response.ok || !payload.success || !payload.data)
          throw new Error(payload.message || "Không thể tải cầu thủ ghi bàn.");
        if (controller.signal.aborted) return;
        setData(payload.data);
        setDrafts(payload.data.scorers.map((row) => ({ ...row, custom: row.goals > 5 })));
      } catch (err) {
        if (!controller.signal.aborted)
          setError(err instanceof Error ? err.message : "Không thể tải cầu thủ ghi bàn.");
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    }
    void load();
    return () => controller.abort();
  }, [endpoint, retry]);

  const total = drafts.reduce((sum, row) => sum + (row.goals ?? 0), 0);
  const invalidCount = drafts.some(
    (row) => row.goals === null || !Number.isInteger(row.goals) || row.goals < (row.custom ? 6 : 1),
  );
  const exceedsScore = data !== null && total > data.homeScore;
  const noGoals = data?.homeScore === 0 && !data.scorers.length;
  const nothingToSave = !drafts.length && !data?.scorers.length;

  function changeDraft(participantId: string, patch: Partial<Draft>) {
    setDrafts((current) =>
      current.map((row) => (row.participantId === participantId ? { ...row, ...patch } : row)),
    );
  }

  async function save() {
    if (!data || saving || invalidCount || exceedsScore || nothingToSave) return;
    setSaving(true);
    setError(null);
    try {
      const response = await fetch(endpoint, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          scorers: drafts.map(({ participantId, goals }) => ({ participantId, goals })),
        }),
      });
      const payload = (await response.json()) as AppResponse<boolean>;
      if (!response.ok || !payload.success)
        throw new Error(payload.message || "Không thể lưu cầu thủ ghi bàn.");
      message.success("Đã lưu cầu thủ ghi bàn");
      onFinish();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Không thể lưu cầu thủ ghi bàn.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <Modal
      open
      centered
      className="scorers-modal"
      title="Cập nhật cầu thủ ghi bàn"
      width={600}
      onCancel={saving ? undefined : onFinish}
      closable={!saving}
      maskClosable={!saving}
      keyboard={!saving}
      footer={[
        <Button key="skip" disabled={saving} onClick={onFinish}>
          {noGoals ? "Hoàn tất" : afterPayment ? "Bỏ qua" : "Đóng"}
        </Button>,
        !noGoals && (
          <Button
            key="save"
            type="primary"
            disabled={loading || saving || !data || invalidCount || exceedsScore || nothingToSave}
            onClick={save}
          >
            Lưu ghi bàn
          </Button>
        ),
      ]}
    >
      <div className="goal-scorers-dialog" aria-busy={loading || saving}>
        {afterPayment ? (
          <p className="goal-scorers-success">Đã lưu chi phí và chia tiền thành công.</p>
        ) : null}
        {noGoals ? (
          <p className="muted">Đội không ghi bàn ở trận này. Bạn có thể hoàn tất ngay.</p>
        ) : (
          <p className="muted">
            Mỗi người được chọn mặc định 1 bàn. Bạn có thể cập nhật sau trong chi tiết trận.
          </p>
        )}
        {loading ? <LogoLoading label="Đang tải cầu thủ..." size="sm" /> : null}
        {data && !loading && !noGoals ? (
          <>
            <label htmlFor="goal-scorers-select">Cầu thủ ghi bàn</label>
            <Select
              id="goal-scorers-select"
              mode="multiple"
              className="goal-scorers-select"
              placeholder="Chọn cầu thủ đã tham gia"
              optionFilterProp="label"
              value={drafts.map((row) => row.participantId)}
              disabled={saving}
              options={data.participants
                .filter((row) => row.eligible)
                .map((row) => ({ value: row.id, label: row.name }))}
              onChange={(ids: string[]) =>
                setDrafts((current) =>
                  ids.map(
                    (participantId) =>
                      current.find((row) => row.participantId === participantId) ?? {
                        participantId,
                        goals: 1,
                        custom: false,
                      },
                  ),
                )
              }
              notFoundContent="Chưa có cầu thủ tham gia trận này"
            />
            <div className="goal-scorers-choices">
              {drafts.map((row) => (
                <div key={row.participantId} className="goal-scorer-choice">
                  <strong>
                    {data.participants.find((player) => player.id === row.participantId)?.name ??
                      "Cầu thủ"}
                  </strong>
                  <Radio.Group
                    aria-label={`Số bàn của ${data.participants.find((player) => player.id === row.participantId)?.name ?? "cầu thủ"}`}
                    optionType="button"
                    buttonStyle="solid"
                    disabled={saving}
                    value={row.custom ? "custom" : row.goals}
                    options={[
                      ...[1, 2, 3, 4, 5].map((goals) => ({ label: String(goals), value: goals })),
                      { label: "Khác", value: "custom" },
                    ]}
                    onChange={(event) =>
                      changeDraft(
                        row.participantId,
                        event.target.value === "custom"
                          ? { custom: true, goals: row.goals && row.goals > 5 ? row.goals : null }
                          : { goals: Number(event.target.value), custom: false },
                      )
                    }
                  />
                  {row.custom ? (
                    <InputNumber
                      aria-label="Nhập số bàn lớn hơn 5"
                      placeholder="Số bàn > 5"
                      min={6}
                      max={2147483647}
                      step={1}
                      value={row.goals}
                      disabled={saving}
                      onChange={(goals) => changeDraft(row.participantId, { goals })}
                    />
                  ) : null}
                </div>
              ))}
            </div>
            <p
              className={`goal-scorers-total${exceedsScore ? " is-error" : ""}`}
              aria-live="polite"
            >
              Đã phân bổ{" "}
              <strong>
                {total}/{data.homeScore}
              </strong>{" "}
              bàn của đội mình.
            </p>
            {exceedsScore ? (
              <p role="alert" className="goal-scorers-error">
                Tổng bàn của các cầu thủ vượt tỉ số đội mình. Kiểm tra lại số bàn hoặc cập nhật tỉ
                số trận.
              </p>
            ) : total < data.homeScore ? (
              <p className="muted">
                Còn {data.homeScore - total} bàn chưa gán cầu thủ. Bạn vẫn có thể lưu và bổ sung
                sau.
              </p>
            ) : null}
            {invalidCount ? (
              <p role="alert" className="goal-scorers-error">
                Nhập số bàn nguyên lớn hơn 5 cho mục “Khác”.
              </p>
            ) : null}
          </>
        ) : null}
        {error ? (
          <div role="alert">
            <p className="goal-scorers-error">{error}</p>
            {!data && !loading ? (
              <Button onClick={() => setRetry((value) => value + 1)}>Thử lại</Button>
            ) : null}
          </div>
        ) : null}
        {saving ? <LogoLoading label="Đang lưu ghi bàn..." size="sm" /> : null}
      </div>
    </Modal>
  );
}
