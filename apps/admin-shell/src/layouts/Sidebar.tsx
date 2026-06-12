import { useEffect, useState } from 'react';
import { Button, Layout, Menu, type MenuProps } from 'antd';
import BarChartOutlined from '@ant-design/icons/es/icons/BarChartOutlined';
import CalculatorOutlined from '@ant-design/icons/es/icons/CalculatorOutlined';
import DashboardOutlined from '@ant-design/icons/es/icons/DashboardOutlined';
import MenuFoldOutlined from '@ant-design/icons/es/icons/MenuFoldOutlined';
import MenuUnfoldOutlined from '@ant-design/icons/es/icons/MenuUnfoldOutlined';
import SettingOutlined from '@ant-design/icons/es/icons/SettingOutlined';
import ShopOutlined from '@ant-design/icons/es/icons/ShopOutlined';
import ShoppingCartOutlined from '@ant-design/icons/es/icons/ShoppingCartOutlined';
import ThunderboltOutlined from '@ant-design/icons/es/icons/ThunderboltOutlined';
import { navigateTo, readAdminRoute } from '../router';

const { Sider } = Layout;

const navItems: MenuProps['items'] = [
  { key: 'overview', icon: <DashboardOutlined />, label: 'Tổng quan' },
  { key: 'orders', icon: <ShoppingCartOutlined />, label: 'Đơn hàng' },
  { key: 'products', icon: <ShopOutlined />, label: 'Sản phẩm' },
  { key: 'flash-sales', icon: <ThunderboltOutlined />, label: 'Flash Sale' },
  { key: 'reports', icon: <BarChartOutlined />, label: 'Báo cáo' },
  { key: 'profit-calculator', icon: <CalculatorOutlined />, label: 'Tính lỗ lãi Sàn' },
  { key: 'settings', icon: <SettingOutlined />, label: 'Cài đặt', disabled: true },
];

type SidebarProps = {
  collapsed: boolean;
  onCollapse: (collapsed: boolean) => void;
};

export function Sidebar({ collapsed, onCollapse }: SidebarProps) {
  const [selectedKey, setSelectedKey] = useState(() => readAdminRoute());

  useEffect(() => {
    function handleRouteChange() {
      setSelectedKey(readAdminRoute());
    }

    window.addEventListener('popstate', handleRouteChange);
    return () => window.removeEventListener('popstate', handleRouteChange);
  }, []);

  function handleMenuClick({ key }: { key: string }) {
    const routes: Record<string, string> = {
      overview: '/overview',
      orders: '/orders',
      products: '/products',
      'flash-sales': '/flash-sales',
      reports: '/reports',
      'profit-calculator': '/profit-calculator',
    };

    const path = routes[key];
    if (path) navigateTo(path);
  }

  return (
    <Sider
      breakpoint="lg"
      className="admin-sider"
      collapsed={collapsed}
      collapsedWidth={72}
      onCollapse={onCollapse}
      trigger={null}
      width={248}
    >
      <div className={collapsed ? 'brand brand-collapsed' : 'brand'}>
        {!collapsed ? (
          <>
            <div className="brand-mark">H</div>
            <div className="brand-copy">
              <strong>Hastore</strong>
              <span>Admin Portal</span>
            </div>
          </>
        ) : null}

        <Button
          aria-label={collapsed ? 'Mở sidebar' : 'Đóng sidebar'}
          className="sidebar-toggle"
          icon={collapsed ? <MenuUnfoldOutlined /> : <MenuFoldOutlined />}
          onClick={() => onCollapse(!collapsed)}
          shape="circle"
          type="text"
        />
      </div>

      <Menu
        className="admin-menu"
        inlineCollapsed={collapsed}
        items={navItems}
        mode="inline"
        onClick={handleMenuClick}
        selectedKeys={[selectedKey]}
        theme="dark"
      />
    </Sider>
  );
}
