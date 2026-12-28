import { PageHeader } from "@/components/common/PageHeader";
import { MatchForm } from "@/features/matches/components/MatchForm";
import { listTeamMembers } from "@/features/members/services/memberApiService";
import { getCurrentTeam } from "@/features/team-profile/services/teamService";

export default async function NewMatchPage() {
  const team = (await getCurrentTeam()).data;

  if (!team) {
    return <PageHeader title="Không tìm thấy team" />;
  }

  const result = await listTeamMembers(team.id);
  if (!result.success || !result.data) {
    return (
      <PageHeader
        title="Không thể tải danh sách thành viên"
        subtitle="Vui lòng tải lại trang trước khi tạo trận."
      />
    );
  }
  const members = result.data.filter((member) => member.status === "active");

  return (
    <div className="page-stack">
      <PageHeader
        variant="form"
        title="Tạo trận mới"
        subtitle="Sau khi tạo xong, sao chép thông tin ngắn gọn và mở nhóm Zalo."
      />
      <MatchForm
        key={team.id}
        teamId={team.id}
        mode="create"
        memberOptions={members}
        initialParticipantMemberIds={members
          .filter((member) => member.isRegular)
          .map((member) => member.id)}
        submitLabel="Tạo trận và lấy nội dung Zalo"
      />
    </div>
  );
}
