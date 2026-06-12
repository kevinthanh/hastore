import { useState } from 'react';
import { Tabs, Typography, type TabsProps } from 'antd';
import CalculatorOutlined from '@ant-design/icons/es/icons/CalculatorOutlined';
import { ShopeeProfitCalculatorView } from './shopee/ShopeeProfitCalculatorView';
import { TikTokProfitCalculatorView } from './tiktok/TikTokProfitCalculatorView';

const { Text, Title } = Typography;

export type ProfitCalculatorTab = 'shopee' | 'tiktok';

type ProfitCalculatorViewProps = {
  initialTab?: ProfitCalculatorTab;
};

// Khi initialTab đổi (chuyển route /shopee/calculator <-> /tiktok/calculator),
// OrdersApp truyền key={tab} để remount component, nên không cần effect sync state.
export function ProfitCalculatorView({ initialTab = 'shopee' }: ProfitCalculatorViewProps) {
  const [activeTab, setActiveTab] = useState<ProfitCalculatorTab>(initialTab);

  const tabItems: TabsProps['items'] = [
    {
      key: 'shopee',
      label: 'Shopee',
      children: <ShopeeProfitCalculatorView embedded />,
    },
    {
      key: 'tiktok',
      label: 'TikTok',
      children: <TikTokProfitCalculatorView embedded />,
    },
  ];

  return (
    <section className="orders-mfe profit-calculator-page">
      <div className="calculator-header">
        <div>
          <Title level={4} className="page-title">
            <CalculatorOutlined className="title-icon" />
            Tính lỗ lãi Sàn
          </Title>
          <Text type="secondary">So sánh lợi nhuận theo từng sàn từ cùng một khu vực thao tác.</Text>
        </div>
      </div>

      <Tabs
        activeKey={activeTab}
        className="profit-calculator-tabs"
        items={tabItems}
        onChange={(key) => setActiveTab(key as ProfitCalculatorTab)}
      />
    </section>
  );
}
