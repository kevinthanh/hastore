import { Avatar, Badge, Button, Dropdown, Layout, Space, Tooltip, Typography, type MenuProps } from 'antd';
import BellOutlined from '@ant-design/icons/es/icons/BellOutlined';
import LogoutOutlined from '@ant-design/icons/es/icons/LogoutOutlined';
import UserOutlined from '@ant-design/icons/es/icons/UserOutlined';
import type { Session } from '../features/auth/auth.types';

const { Header } = Layout;
const { Title } = Typography;

type HeaderBarProps = {
  title: string;
  notificationCount: number;
  onClearNotifications: () => void;
  onLogout: () => void | Promise<void>;
  session: Session;
};

export function HeaderBar({ title, notificationCount, onClearNotifications, onLogout, session }: HeaderBarProps) {
  const userMenu: MenuProps['items'] = [
    {
      key: 'logout',
      icon: <LogoutOutlined />,
      label: 'Đăng xuất',
      onClick: onLogout,
    },
  ];

  return (
    <Header className="admin-header">
      <div className="header-left">
        <div>
          <Title className="page-title" level={3}>
            {title}
          </Title>
        </div>
      </div>

      <Space size="middle">
        <Tooltip title={notificationCount > 0 ? `${notificationCount} đơn hàng mới` : 'Chưa có thông báo mới'}>
          <Badge count={notificationCount} overflowCount={99} size="small">
            <Button
              aria-label="Thông báo đơn hàng mới"
              icon={<BellOutlined />}
              onClick={onClearNotifications}
              shape="circle"
            />
          </Badge>
        </Tooltip>
        <Dropdown menu={{ items: userMenu }} placement="bottomRight" trigger={['click']}>
          <Button className="user-button" type="text">
            <Avatar icon={<UserOutlined />} size="small" />
            <span>{session.user.name}</span>
          </Button>
        </Dropdown>
      </Space>
    </Header>
  );
}
