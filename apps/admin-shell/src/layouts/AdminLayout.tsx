import { useState, type ReactNode } from 'react';
import { Layout } from 'antd';
import type { Session } from '../features/auth/auth.types';
import { HeaderBar } from './HeaderBar';
import { Sidebar } from './Sidebar';

const { Content } = Layout;

type AdminLayoutProps = {
  children: ReactNode;
  hideHeader?: boolean;
  pageTitle: string;
  notificationCount: number;
  onClearNotifications: () => void;
  onLogout: () => void | Promise<void>;
  session: Session;
};

export function AdminLayout({
  children,
  hideHeader = false,
  pageTitle,
  notificationCount,
  onClearNotifications,
  onLogout,
  session,
}: AdminLayoutProps) {
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);

  return (
    <Layout className="admin-layout">
      <Sidebar collapsed={sidebarCollapsed} onCollapse={setSidebarCollapsed} />

      <Layout className="admin-main">
        {hideHeader ? null : (
          <HeaderBar
            title={pageTitle}
            notificationCount={notificationCount}
            onClearNotifications={onClearNotifications}
            onLogout={onLogout}
            session={session}
          />
        )}
        <Content className="admin-content">{children}</Content>
      </Layout>
    </Layout>
  );
}
