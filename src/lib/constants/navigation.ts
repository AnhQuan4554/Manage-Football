import {
  BarChartOutlined,
  CoffeeOutlined,
  CalendarOutlined,
  HomeOutlined,
  HistoryOutlined,
  PictureOutlined,
  SettingOutlined,
  TeamOutlined,
  TrophyOutlined,
  UsergroupAddOutlined,
  WalletOutlined,
} from "@ant-design/icons";

export const bottomTabs = [
  { href: "/dashboard", label: "Trang chủ", icon: HomeOutlined },
  { href: "/matches", label: "Lịch đá", icon: CalendarOutlined },
  { href: "/statistics", label: "Thống kê", icon: BarChartOutlined },
  { href: "/team", label: "Đội", icon: TeamOutlined },
];

export const moreLinks = [
  { href: "/members", label: "Thành viên", icon: UsergroupAddOutlined },
  { href: "/lineup", label: "Đội hình", icon: TrophyOutlined },
  { href: "/media", label: "Media", icon: PictureOutlined },
  { href: "/settings", label: "Cài đặt", icon: SettingOutlined },
];

export const statisticsLinks = [
  { href: "/statistics", label: "Tài chính", icon: WalletOutlined },
  { href: "/statistics/expenses", label: "Khoản khác", icon: CoffeeOutlined },
  { href: "/statistics/matches", label: "Trận đấu", icon: TrophyOutlined },
  { href: "/statistics/opponents", label: "Lịch sử đối đầu", icon: HistoryOutlined },
];
