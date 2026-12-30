import { useEffect, useState } from 'react';
import { Button, Layout, Menu, type MenuProps } from 'antd';
import BarChartOutlined from '@ant-design/icons/es/icons/BarChartOutlined';
import CalculatorOutlined from '@ant-design/icons/es/icons/CalculatorOutlined';
import DashboardOutlined from '@ant-design/icons/es/icons/DashboardOutlined';
import MenuFoldOutlined from '@ant-design/icons/es/icons/MenuFoldOutlined';
import MenuUnfoldOutlined from '@ant-design/icons/es/icons/MenuUnfoldOutlined';
import PictureOutlined from '@ant-design/icons/es/icons/PictureOutlined';
import SettingOutlined from '@ant-design/icons/es/icons/SettingOutlined';
import ShopOutlined from '@ant-design/icons/es/icons/ShopOutlined';
import ShoppingCartOutlined from '@ant-design/icons/es/icons/ShoppingCartOutlined';
import GiftOutlined from '@ant-design/icons/es/icons/GiftOutlined';
import TeamOutlined from '@ant-design/icons/es/icons/TeamOutlined';
import ThunderboltOutlined from '@ant-design/icons/es/icons/ThunderboltOutlined';
import ExperimentOutlined from '@ant-design/icons/es/icons/ExperimentOutlined';
import { navigateTo, readAdminRoute } from '../router';

const { Sider } = Layout;

const navItems: MenuProps['items'] = [
  { key: 'overview', icon: <DashboardOutlined />, label: 'Tổng quan' },
  {
    key: 'orders-group',
    icon: <ShoppingCartOutlined />,
    label: 'Đơn hàng',
    children: [
      { key: 'order-create', label: 'Tạo đơn và giao hàng' },
      { key: 'orders', label: 'Danh sách đơn hàng' },
      { key: 'returns', label: 'Khách trả hàng' },
    ],
  },
  {
    key: 'products-group',
    icon: <ShopOutlined />,
    label: 'Sản phẩm',
    children: [
      { key: 'products', label: 'Danh sách sản phẩm' },
      // Các mục dưới đây chưa có màn hình, để dạng tắt cho tới khi được làm.
      { key: 'inventory', label: 'Quản lý kho' },
      { key: 'purchase-orders', label: 'Đặt hàng nhập', disabled: true },
      { key: 'goods-receipt', label: 'Nhập hàng', disabled: true },
      { key: 'stocktake', label: 'Kiểm hàng', disabled: true },
      { key: 'transfers', label: 'Chuyển hàng', disabled: true },
      { key: 'suppliers', label: 'Nhà cung cấp', disabled: true },
      { key: 'cost-adjustment', label: 'Điều chỉnh giá vốn', disabled: true },
    ],
  },
  { key: 'flash-sales', icon: <ThunderboltOutlined />, label: 'Flash Sale' },
  { key: 'customers', icon: <TeamOutlined />, label: 'Khách hàng' },
  { key: 'vouchers', icon: <GiftOutlined />, label: 'Voucher' },
  { key: 'banners', icon: <PictureOutlined />, label: 'Banner quảng cáo' },
  { key: 'reports', icon: <BarChartOutlined />, label: 'Báo cáo' },
  { key: 'profit-calculator', icon: <CalculatorOutlined />, label: 'Tính lỗ lãi Sàn' },
  { key: 'try-on', icon: <ExperimentOutlined />, label: 'Thử sản phẩm AR' },
  { key: 'settings', icon: <SettingOutlined />, label: 'Cài đặt' },
];

// Nhóm menu cha và các route con của nó, dùng để tự mở nhóm khi đang ở một trang con.
const MENU_GROUPS: Record<string, string[]> = {
  'orders-group': ['order-create', 'orders', 'returns'],
  'products-group': ['products', 'inventory'],
};

function findGroupKey(route: string) {
  return Object.keys(MENU_GROUPS).find((groupKey) => MENU_GROUPS[groupKey].includes(route));
}

type SidebarProps = {
  collapsed: boolean;
  onCollapse: (collapsed: boolean) => void;
};

export function Sidebar({ collapsed, onCollapse }: SidebarProps) {
  const [selectedKey, setSelectedKey] = useState(() => readAdminRoute());
  const [openKeys, setOpenKeys] = useState<string[]>(() => {
    const groupKey = findGroupKey(readAdminRoute());
    return groupKey ? [groupKey] : [];
  });

  useEffect(() => {
    function handleRouteChange() {
      const route = readAdminRoute();
      setSelectedKey(route);

      // Mở nhóm chứa mục con khi điều hướng tới nó từ nơi khác (nút, link).
      const groupKey = findGroupKey(route);

      if (groupKey) {
        setOpenKeys((keys) => (keys.includes(groupKey) ? keys : [...keys, groupKey]));
      }
    }

    window.addEventListener('popstate', handleRouteChange);
    return () => window.removeEventListener('popstate', handleRouteChange);
  }, []);

  function handleMenuClick({ key }: { key: string }) {
    const routes: Record<string, string> = {
      overview: '/overview',
      'order-create': '/orders/create',
      orders: '/orders',
      products: '/products',
      inventory: '/inventory',
      'flash-sales': '/flash-sales',
      banners: '/banners',
      customers: '/customers',
      vouchers: '/vouchers',
      settings: '/settings',
      returns: '/returns',
      reports: '/reports',
      'profit-calculator': '/profit-calculator',
      'try-on': '/try-on',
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
        onOpenChange={setOpenKeys}
        openKeys={collapsed ? undefined : openKeys}
        selectedKeys={[selectedKey]}
        theme="dark"
      />
    </Sider>
  );
}
