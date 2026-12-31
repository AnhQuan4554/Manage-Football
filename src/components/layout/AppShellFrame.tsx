"use client";

import Image from "next/image";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Drawer, Dropdown, Space } from "antd";
import { MenuOutlined, RightOutlined, UserOutlined } from "@ant-design/icons";
import { useState, type ReactNode } from "react";
import { bottomTabs, moreLinks, statisticsLinks } from "@/lib/constants/navigation";
import type { Team } from "@/features/team-profile/types";
import { TeamSwitcher } from "@/components/layout/TeamSwitcher";

import { AuthSessionSync } from "@/features/auth/components/AuthSessionSync";
import { AccountMenu } from "@/features/auth/components/AccountMenu";
import { useCanManage } from "@/features/auth/components/Permissions";
import type { Account } from "@/features/auth/types";
import { isPublicViewPath } from "@/features/auth/utils";

type NavItem = (typeof bottomTabs)[number] | (typeof moreLinks)[number];

export function AppShellFrame({
  team,
  teams,
  account,
  children,
}: {
  team: Team | null;
  teams: Team[];
  account: Account | null;
  children: ReactNode;
}) {
  const pathname = usePathname();
  const canManage = useCanManage();
  const [moreOpen, setMoreOpen] = useState(false);
  const primaryTabs = canManage
    ? bottomTabs
    : bottomTabs.filter(({ href }) => isPublicViewPath(href));
  const extraLinks = canManage ? moreLinks : [];
  const desktopLinks: NavItem[] = [...primaryTabs, ...extraLinks];
  const drawerTitle = canManage ? "Thêm" : "Tài khoản";

  return (
    <div className="app-shell">
      <AuthSessionSync />
      <aside className="sidebar">
        <div className="brand-row">
          <Image
            src={team?.logoUrl || "/logo-transparent.png"}
            alt={team?.name || "Pinkstorm FC Manage"}
            width={56}
            height={56}
            className="brand-logo"
          />
          <div>
            <strong>{team?.name || "Chưa có dữ liệu đội"}</strong>
            <div className="muted" style={{ fontSize: 12 }}>
              {team?.area}
            </div>
          </div>
        </div>
        <nav>
          <Space direction="vertical" size={8} style={{ width: "100%" }}>
            {desktopLinks.map((item) => (
              <ShellLink key={item.href} item={item} pathname={pathname} />
            ))}
          </Space>
        </nav>
        <div className="sidebar-footer">
          <AccountMenu account={account} />
          {canManage && <TeamSwitcher team={team} teams={teams} />}
        </div>
      </aside>

      <div className="shell-content">
        <header className="mobile-topbar">
          <Image
            src={team?.logoUrl || "/logo-transparent.png"}
            alt={team?.name || "Pinkstorm FC Manage"}
            width={36}
            height={36}
            className="brand-logo"
          />
          {canManage ? (
            <TeamSwitcher team={team} teams={teams} compact />
          ) : (
            <strong className="team-switcher-name">{team?.name || "Chưa có dữ liệu đội"}</strong>
          )}
        </header>
        <main className="main">{children}</main>
        <nav className="bottom-nav">
          {primaryTabs.map((item) => (
            <ShellLink key={item.href} item={item} pathname={pathname} compact />
          ))}
          <button className="button-reset" type="button" onClick={() => setMoreOpen(true)}>
            {canManage ? <MenuOutlined /> : <UserOutlined />}
            <span>{drawerTitle}</span>
          </button>
        </nav>
      </div>

      <Drawer
        title={drawerTitle}
        placement="bottom"
        open={moreOpen}
        onClose={() => setMoreOpen(false)}
        height="auto"
      >
        <Space direction="vertical" size={8} style={{ width: "100%" }}>
          {extraLinks.map((item) => (
            <Link
              key={item.href}
              href={item.href}
              className="drawer-link"
              onClick={() => setMoreOpen(false)}
            >
              <span className="icon-chip">
                <item.icon />
              </span>
              <span style={{ minWidth: 0, flex: 1 }}>
                <strong>{item.label}</strong>
              </span>
              <RightOutlined className="muted" />
            </Link>
          ))}
          <AccountMenu account={account} />
        </Space>
      </Drawer>
    </div>
  );
}

function ShellLink({
  item,
  pathname,
  compact = false,
}: {
  item: NavItem;
  pathname: string;
  compact?: boolean;
}) {
  const active = pathname === item.href || pathname.startsWith(`${item.href}/`);

  if (item.href === "/statistics") {
    return (
      <Dropdown
        trigger={compact ? ["click"] : ["hover", "click"]}
        placement={compact ? "topRight" : "bottomLeft"}
        menu={{
          selectable: true,
          selectedKeys: [pathname],
          items: statisticsLinks.map(({ href, label, icon: Icon }) => ({
            key: href,
            icon: <Icon />,
            label: (
              <Link href={href} prefetch={false}>
                {label}
              </Link>
            ),
          })),
        }}
        overlayClassName="statistics-menu"
      >
        <button
          type="button"
          aria-haspopup="menu"
          className={`nav-link statistics-trigger${active ? " active" : ""}`}
        >
          <item.icon />
          <span>{item.label}</span>
          {!compact && <RightOutlined className="statistics-chevron" />}
        </button>
      </Dropdown>
    );
  }

  return (
    <Link className={active ? "nav-link active" : "nav-link"} href={item.href} prefetch={false}>
      <item.icon />
      <span>{compact ? item.label.replace("Lịch đá", "Trận") : item.label}</span>
    </Link>
  );
}
