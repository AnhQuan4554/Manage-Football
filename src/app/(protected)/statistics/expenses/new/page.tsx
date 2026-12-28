import Link from "next/link";
import { ArrowLeftOutlined } from "@ant-design/icons";
import { PageHeader } from "@/components/common/PageHeader";
import { ExpenseForm } from "@/features/expenses/components/ExpenseForm";
import { listTeamMembers } from "@/features/members/services/memberApiService";
import { getCurrentTeam } from "@/features/team-profile/services/teamService";
import { getVietnamDateKey } from "@/lib/utils/format";

export default async function NewExpensePage() {
  const team = (await getCurrentTeam()).data;
  if (!team) return <PageHeader title="Không tìm thấy đội bóng" />;
  const members = await listTeamMembers(team.id);
  if (!members.data) return <PageHeader title="Không thể tải danh sách thành viên" />;
  return (
    <div className="page-stack">
      <Link href="/statistics/expenses" className="muted">
        <ArrowLeftOutlined /> Khoản khác
      </Link>
      <PageHeader
        title="Tạo khoản khác"
        variant="form"
        subtitle="Chia đều chi phí liên hoan, nước uống và các hoạt động chung."
      />
      <ExpenseForm
        key={team.id}
        teamId={team.id}
        members={members.data.filter((m) => m.status === "active")}
        today={getVietnamDateKey()}
      />
    </div>
  );
}
