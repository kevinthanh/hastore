import { useCallback, useEffect, useState } from 'react';
import { ConfigProvider, Spin, Typography, theme } from 'antd';
import { LoginPage } from './features/auth/LoginPage';
import { ForgotPasswordModal } from './features/auth/ForgotPasswordModal';
import { useSession } from './features/auth/useSession';
import { AdminLayout } from './layouts/AdminLayout';
import { OrdersRemote, type OrderRealtimeNotification } from './remotes/OrdersRemote';
import { getPageTitle, isFullPageRoute, readAdminRoute } from './router';

const { Text } = Typography;

export function App() {
  const { checkingSession, login, loginError, loginLoading, logout, session } = useSession();
  const [currentPath, setCurrentPath] = useState(() => window.location.pathname);
  const [forgotOpen, setForgotOpen] = useState(false);
  const [newOrderCount, setNewOrderCount] = useState(0);
  const handleLogout = useCallback(async () => {
    setNewOrderCount(0);
    await logout();
  }, [logout]);
  const handleAuthExpired = useCallback(() => {
    void handleLogout();
  }, [handleLogout]);
  const handleNewOrder = useCallback((_order: OrderRealtimeNotification) => {
    setNewOrderCount((current) => current + 1);
  }, []);
  const handleReturnChange = useCallback(() => {
    setNewOrderCount((current) => current + 1);
  }, []);
  const handleClearNotifications = useCallback(() => {
    setNewOrderCount(0);
  }, []);

  useEffect(() => {
    function handleRouteChange() {
      setCurrentPath(window.location.pathname);
    }

    window.addEventListener('popstate', handleRouteChange);
    return () => window.removeEventListener('popstate', handleRouteChange);
  }, []);

  return (
    <ConfigProvider
      theme={{
        algorithm: theme.defaultAlgorithm,
        token: {
          colorPrimary: '#1677ff',
          borderRadius: 6,
          fontFamily:
            'Inter, ui-sans-serif, system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif',
        },
        components: {
          Layout: {
            headerBg: '#ffffff',
            siderBg: '#101828',
          },
          Menu: {
            darkItemBg: '#101828',
            darkSubMenuItemBg: '#101828',
            darkItemSelectedBg: '#175cd3',
          },
        },
      }}
    >
      {checkingSession ? (
        <div className="boot-loading">
          <Spin />
          <Text type="secondary">Đang kiểm tra phiên đăng nhập...</Text>
        </div>
      ) : session ? (
        <AdminLayout
          hideHeader={isFullPageRoute(currentPath)}
          pageTitle={getPageTitle(currentPath)}
          notificationCount={newOrderCount}
          onClearNotifications={handleClearNotifications}
          onLogout={handleLogout}
          session={session}
        >
          <OrdersRemote
            accessToken={session.accessToken}
            currentPath={currentPath}
            onAuthExpired={handleAuthExpired}
            onNewOrder={handleNewOrder}
            onReturnChange={handleReturnChange}
            routeKey={readAdminRoute(currentPath)}
          />
        </AdminLayout>
      ) : (
        <>
          <LoginPage
            error={loginError}
            loading={loginLoading}
            onForgotPassword={() => setForgotOpen(true)}
            onLogin={login}
          />
          <ForgotPasswordModal onCancel={() => setForgotOpen(false)} open={forgotOpen} />
        </>
      )}
    </ConfigProvider>
  );
}
