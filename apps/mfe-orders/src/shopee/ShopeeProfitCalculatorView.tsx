import { useEffect, useMemo, useState, type ChangeEvent, type FocusEvent } from 'react';
import {
  Button,
  Card,
  Col,
  Input,
  InputNumber,
  Row,
  Space,
  Statistic,
  Table,
  Tag,
  Tooltip,
  Typography,
  type TableColumnsType,
} from 'antd';
import CalculatorOutlined from '@ant-design/icons/es/icons/CalculatorOutlined';
import ReloadOutlined from '@ant-design/icons/es/icons/ReloadOutlined';
import { formatMoney } from '../orderFormatters';

const { Text, Title } = Typography;

const STORAGE_KEY = 'hastore.shopee.profit-calculator.v1';

type ShopeeFeeConfig = {
  fixedFeeRate: number;
  paymentFeeRate: number;
  voucherExtraRate: number;
  contentExtraRate: number;
  affiliateFeeRate: number;
  adsFeeRate: number;
  pishipFee: number;
  infrastructureFee: number;
  shippingSupport: number;
  operatingCostRate: number;
};

type CalculationInput = {
  costPrice: number;
  sellingPrice: number;
};

type ShopeeAmounts = {
  adsFee: number;
  affiliateFee: number;
  breakEvenPrice: number | null;
  contentExtraFee: number;
  feeBase: number;
  fixedFee: number;
  margin: number;
  operatingCost: number;
  paymentFee: number;
  percentageRateTotal: number;
  profit: number;
  remainingBeforeCost: number;
  shopeeFee: number;
  totalCost: number;
  totalFeeAndCost: number;
  voucherExtraFee: number;
};

type BreakdownRow = {
  key: string;
  label: string;
  formula: string;
  value: number;
};

const defaultConfig: ShopeeFeeConfig = {
  fixedFeeRate: 0,
  paymentFeeRate: 0,
  voucherExtraRate: 0,
  contentExtraRate: 0,
  affiliateFeeRate: 0,
  adsFeeRate: 0,
  pishipFee: 0,
  infrastructureFee: 0,
  shippingSupport: 0,
  operatingCostRate: 0,
};

const defaultInput: CalculationInput = {
  costPrice: 0,
  sellingPrice: 0,
};

type ProfitCalculatorViewProps = {
  embedded?: boolean;
};

export function ShopeeProfitCalculatorView({ embedded = false }: ProfitCalculatorViewProps = {}) {
  const [config, setConfig] = useState<ShopeeFeeConfig>(() => readStoredConfig());
  const [input, setInput] = useState<CalculationInput>(defaultInput);

  useEffect(() => {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(config));
  }, [config]);

  const result = useMemo(() => {
    const amounts = calculateShopeeAmounts(input, config);

    const rows: BreakdownRow[] = [
      { key: 'costPrice', label: 'Giá vốn', formula: 'Theo sản phẩm', value: input.costPrice },
      {
        key: 'fixedFeeRate',
        label: 'Phí cố định',
        formula: `${formatRate(config.fixedFeeRate)} x giá bán`,
        value: amounts.fixedFee,
      },
      {
        key: 'paymentFeeRate',
        label: 'Phí thanh toán',
        formula: `${formatRate(config.paymentFeeRate)} x giá bán`,
        value: amounts.paymentFee,
      },
      {
        key: 'voucherExtraRate',
        label: 'Voucher Extra',
        formula: `${formatRate(config.voucherExtraRate)} x giá bán`,
        value: amounts.voucherExtraFee,
      },
      {
        key: 'contentExtraRate',
        label: 'Content Extra',
        formula: `${formatRate(config.contentExtraRate)} x giá bán`,
        value: amounts.contentExtraFee,
      },
      {
        key: 'affiliateFeeRate',
        label: 'Phí Affiliate',
        formula: `${formatRate(config.affiliateFeeRate)} x giá bán`,
        value: amounts.affiliateFee,
      },
      {
        key: 'adsFeeRate',
        label: 'Phí quảng cáo',
        formula: `${formatRate(config.adsFeeRate)} x giá bán`,
        value: amounts.adsFee,
      },
      { key: 'pishipFee', label: 'Phí Piship', formula: 'Theo đơn', value: config.pishipFee },
      { key: 'infrastructureFee', label: 'Phí hạ tầng', formula: 'Theo đơn', value: config.infrastructureFee },
      {
        key: 'shippingSupport',
        label: 'Trợ phí vận chuyển shop chịu',
        formula: 'Theo đơn',
        value: config.shippingSupport,
      },
      {
        key: 'operatingCostRate',
        label: 'Đóng gói/vận hành',
        formula: `${formatRate(config.operatingCostRate)} x giá bán`,
        value: amounts.operatingCost,
      },
    ].filter((row) => row.key === 'costPrice' || isConfiguredFee(row.key, config));

    return {
      ...amounts,
      rows,
    };
  }, [config, input]);

  const breakdownColumns = useMemo<TableColumnsType<BreakdownRow>>(
    () => [
      {
        title: 'Khoản',
        dataIndex: 'label',
        render: (value: string) => <Text>{value}</Text>,
      },
      {
        title: 'Cách tính',
        dataIndex: 'formula',
        width: 190,
        render: (value: string) => <Text type="secondary">{value}</Text>,
      },
      {
        title: 'Số tiền',
        dataIndex: 'value',
        align: 'right',
        width: 150,
        render: (value: number) => <Text strong>{formatMoney(value)}</Text>,
      },
    ],
    [],
  );

  const isProfit = result.profit >= 0;

  function updateConfig(field: keyof ShopeeFeeConfig, value: number | null) {
    setConfig((current) => ({ ...current, [field]: normalizeNumber(value) }));
  }

  function updateInput(field: keyof CalculationInput, value: number | null) {
    setInput((current) => ({ ...current, [field]: normalizeNumber(value) }));
  }

  function resetConfig() {
    setConfig(defaultConfig);
  }

  return (
    <section className="orders-mfe shopee-calculator">
      {!embedded ? (
        <div className="calculator-header">
          <div>
            <Title level={4} className="page-title">
              <CalculatorOutlined className="title-icon" />
              Tính lãi Shopee
            </Title>
            <Text type="secondary">Nhập giá vốn, giá bán và các thông số phí đang áp dụng.</Text>
          </div>
          <Tooltip title="Đặt lại thông số phí">
            <Button icon={<ReloadOutlined />} onClick={resetConfig}>
              Đặt lại
            </Button>
          </Tooltip>
        </div>
      ) : null}

      <Row gutter={[12, 12]}>
        <Col lg={6} md={12} xs={24}>
          <Card className="stat-card calculator-result-card">
            <Statistic title="Giá bán" value={input.sellingPrice} formatter={(value) => formatMoney(Number(value))} />
          </Card>
        </Col>
        <Col lg={6} md={12} xs={24}>
          <Card className="stat-card calculator-result-card">
            <Statistic
              title="Tổng phí và chi phí"
              value={result.totalFeeAndCost}
              formatter={(value) => formatMoney(Number(value))}
            />
          </Card>
        </Col>
        <Col lg={6} md={12} xs={24}>
          <Card className="stat-card calculator-result-card">
            <Statistic
              title="Tiền còn trước vốn"
              value={result.remainingBeforeCost}
              formatter={(value) => formatMoney(Number(value))}
            />
          </Card>
        </Col>
        <Col lg={6} md={12} xs={24}>
          <Card className="stat-card calculator-result-card">
            <Statistic
              title="Lãi / âm"
              value={result.profit}
              formatter={(value) => formatMoney(Number(value))}
              valueStyle={{ color: isProfit ? '#12b76a' : '#ff4d4f' }}
            />
            <Tag color={isProfit ? 'green' : 'red'}>{isProfit ? 'Lãi' : 'Âm'}</Tag>
          </Card>
        </Col>
      </Row>

      <Row gutter={[12, 12]}>
        <Col xl={10} lg={11} xs={24}>
          <Card className="orders-card" title="Giá sản phẩm">
            <div className="calculator-form-grid">
              <MoneyField label="Giá vốn" onChange={(value) => updateInput('costPrice', value)} value={input.costPrice} />
              <MoneyField
                label="Giá bán"
                onChange={(value) => updateInput('sellingPrice', value)}
                value={input.sellingPrice}
              />
            </div>
          </Card>

          <Card className="orders-card calculator-config-card" title="Thông số phí">
            <div className="calculator-form-grid">
              <PercentField
                label="Phí cố định"
                onChange={(value) => updateConfig('fixedFeeRate', value)}
                value={config.fixedFeeRate}
              />
              <PercentField
                label="Phí thanh toán"
                onChange={(value) => updateConfig('paymentFeeRate', value)}
                value={config.paymentFeeRate}
              />
              <PercentField
                label="Voucher Extra"
                onChange={(value) => updateConfig('voucherExtraRate', value)}
                value={config.voucherExtraRate}
              />
              <PercentField
                label="Content Extra"
                onChange={(value) => updateConfig('contentExtraRate', value)}
                value={config.contentExtraRate}
              />
              <PercentField
                label="Phí Affiliate"
                onChange={(value) => updateConfig('affiliateFeeRate', value)}
                value={config.affiliateFeeRate}
              />
              <PercentField
                label="Phí quảng cáo"
                onChange={(value) => updateConfig('adsFeeRate', value)}
                value={config.adsFeeRate}
              />
              <MoneyField
                label="Phí Piship"
                onChange={(value) => updateConfig('pishipFee', value)}
                value={config.pishipFee}
              />
              <MoneyField
                label="Phí hạ tầng"
                onChange={(value) => updateConfig('infrastructureFee', value)}
                value={config.infrastructureFee}
              />
              <MoneyField
                label="Trợ phí vận chuyển shop chịu"
                onChange={(value) => updateConfig('shippingSupport', value)}
                value={config.shippingSupport}
              />
              <PercentField
                label="Đóng gói/vận hành"
                onChange={(value) => updateConfig('operatingCostRate', value)}
                value={config.operatingCostRate}
              />
            </div>
          </Card>
        </Col>

        <Col xl={14} lg={13} xs={24}>
          <Card className="orders-card calculator-summary-card" title="Kết quả">
            <div className="calculator-metrics">
              <Metric label="Căn cứ tính phí" value={formatMoney(result.feeBase)} />
              <Metric label="Tổng phần trăm phí" value={`${formatNumber(result.percentageRateTotal)}%`} />
              <Metric label="Biên lợi nhuận" tone={isProfit ? 'positive' : 'negative'} value={`${formatNumber(result.margin)}%`} />
              <Metric
                label="Giá hòa vốn"
                value={result.breakEvenPrice === null ? 'Không hợp lệ' : formatMoney(result.breakEvenPrice)}
              />
            </div>

            <div className="orders-list calculator-breakdown">
              <Table<BreakdownRow>
                columns={breakdownColumns}
                dataSource={result.rows}
                pagination={false}
                rowKey="key"
                scroll={{ x: 560 }}
                size="middle"
                tableLayout="fixed"
                summary={() => (
                  <Table.Summary fixed>
                    <Table.Summary.Row>
                      <Table.Summary.Cell index={0}>
                        <Text strong>Tổng vốn, phí và chi phí</Text>
                      </Table.Summary.Cell>
                      <Table.Summary.Cell index={1} />
                      <Table.Summary.Cell align="right" index={2}>
                        <Text strong>{formatMoney(result.totalCost)}</Text>
                      </Table.Summary.Cell>
                    </Table.Summary.Row>
                    <Table.Summary.Row>
                      <Table.Summary.Cell index={0}>
                        <Space size={6}>
                          <Text strong>Lãi / âm</Text>
                          <Tag color={isProfit ? 'green' : 'red'}>{isProfit ? 'Lãi' : 'Âm'}</Tag>
                        </Space>
                      </Table.Summary.Cell>
                      <Table.Summary.Cell index={1} />
                      <Table.Summary.Cell align="right" index={2}>
                        <Text strong type={isProfit ? 'success' : 'danger'}>
                          {formatMoney(result.profit)}
                        </Text>
                      </Table.Summary.Cell>
                    </Table.Summary.Row>
                  </Table.Summary>
                )}
              />
            </div>
          </Card>
        </Col>
      </Row>
    </section>
  );
}

type NumberFieldProps = {
  label: string;
  max?: number;
  onChange: (value: number | null) => void;
  step?: number;
  value: number;
};

function MoneyField({ label, onChange, value }: NumberFieldProps) {
  const [draft, setDraft] = useState(() => formatMoneyDraft(value));
  const [focused, setFocused] = useState(false);

  // Khi không focus, hiển thị giá trị format từ props; draft chỉ dùng trong lúc gõ.
  const displayValue = focused ? draft : formatMoneyDraft(value);

  function handleChange(event: ChangeEvent<HTMLInputElement>) {
    const nextValue = parseMoneyInput(event.target.value);
    setDraft(formatMoneyDraft(nextValue));
    onChange(nextValue);
  }

  function handleFocus(event: FocusEvent<HTMLInputElement>) {
    setDraft(formatMoneyDraft(value));
    setFocused(true);
    selectInputText(event);
  }

  function handleBlur() {
    setFocused(false);
  }

  return (
    <label className="calculator-field">
      <span>{label}</span>
      <Input
        addonAfter="đ"
        autoComplete="off"
        inputMode="numeric"
        onBlur={handleBlur}
        onChange={handleChange}
        onFocus={handleFocus}
        placeholder="0"
        value={displayValue}
      />
    </label>
  );
}

function PercentField({ label, max = 100, onChange, step = 0.1, value }: NumberFieldProps) {
  return (
    <label className="calculator-field">
      <span>{label}</span>
      <InputNumber<number>
        addonAfter="%"
        max={max}
        min={0}
        onChange={onChange}
        onFocus={selectInputText}
        step={step}
        value={value}
      />
    </label>
  );
}

type MetricProps = {
  label: string;
  tone?: 'positive' | 'negative';
  value: string;
};

function Metric({ label, tone, value }: MetricProps) {
  return (
    <div className="calculator-metric">
      <Text type="secondary">{label}</Text>
      <Text className={tone === 'positive' ? 'metric-positive' : tone === 'negative' ? 'metric-negative' : undefined} strong>
        {value}
      </Text>
    </div>
  );
}

function calculateShopeeAmounts(input: CalculationInput, config: ShopeeFeeConfig): ShopeeAmounts {
  const feeBase = input.sellingPrice;
  const fixedFee = feeBase * (config.fixedFeeRate / 100);
  const paymentFee = feeBase * (config.paymentFeeRate / 100);
  const voucherExtraFee = feeBase * (config.voucherExtraRate / 100);
  const contentExtraFee = feeBase * (config.contentExtraRate / 100);
  const affiliateFee = feeBase * (config.affiliateFeeRate / 100);
  const adsFee = feeBase * (config.adsFeeRate / 100);
  const operatingCost = feeBase * (config.operatingCostRate / 100);
  const percentageRateTotal =
    config.fixedFeeRate +
    config.paymentFeeRate +
    config.voucherExtraRate +
    config.contentExtraRate +
    config.affiliateFeeRate +
    config.adsFeeRate +
    config.operatingCostRate;
  const shopeeFee =
    fixedFee +
    paymentFee +
    voucherExtraFee +
    contentExtraFee +
    affiliateFee +
    adsFee +
    config.pishipFee +
    config.infrastructureFee;
  const totalFeeAndCost = shopeeFee + config.shippingSupport + operatingCost;
  const totalCost = input.costPrice + totalFeeAndCost;
  const remainingBeforeCost = input.sellingPrice - totalFeeAndCost;
  const profit = input.sellingPrice - totalCost;
  const margin = input.sellingPrice > 0 ? (profit / input.sellingPrice) * 100 : 0;
  const breakEvenPrice =
    percentageRateTotal >= 100
      ? null
      : (input.costPrice + config.pishipFee + config.infrastructureFee + config.shippingSupport) /
        (1 - percentageRateTotal / 100);

  return {
    adsFee,
    affiliateFee,
    breakEvenPrice,
    contentExtraFee,
    feeBase,
    fixedFee,
    margin,
    operatingCost,
    paymentFee,
    percentageRateTotal,
    profit,
    remainingBeforeCost,
    shopeeFee,
    totalCost,
    totalFeeAndCost,
    voucherExtraFee,
  };
}

function isConfiguredFee(key: string, config: ShopeeFeeConfig) {
  return key in config && config[key as keyof ShopeeFeeConfig] > 0;
}

function readStoredConfig(): ShopeeFeeConfig {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return defaultConfig;
    const parsed = JSON.parse(raw) as Partial<ShopeeFeeConfig> & Record<string, unknown>;
    return {
      fixedFeeRate: normalizeNumber(parsed.fixedFeeRate),
      paymentFeeRate: normalizeNumber(parsed.paymentFeeRate),
      voucherExtraRate: normalizeNumber(parsed.voucherExtraRate ?? parsed.voucherRate),
      contentExtraRate: normalizeNumber(parsed.contentExtraRate),
      affiliateFeeRate: normalizeNumber(parsed.affiliateFeeRate ?? parsed.affiliateRate),
      adsFeeRate: normalizeNumber(parsed.adsFeeRate ?? parsed.adsRate),
      pishipFee: normalizeNumber(parsed.pishipFee),
      infrastructureFee: normalizeNumber(parsed.infrastructureFee),
      shippingSupport: normalizeNumber(parsed.shippingSupport),
      operatingCostRate: normalizeNumber(parsed.operatingCostRate),
    };
  } catch {
    return defaultConfig;
  }
}

function normalizeNumber(value: unknown): number {
  const numberValue = Number(value);
  return Number.isFinite(numberValue) && numberValue > 0 ? numberValue : 0;
}

function formatNumber(value: number) {
  return Number(value || 0).toLocaleString('vi-VN', {
    maximumFractionDigits: 2,
  });
}

function formatRate(value: number) {
  return `${formatNumber(value)}%`;
}

function formatPlainMoney(value: number) {
  return Number(value || 0).toLocaleString('vi-VN', {
    maximumFractionDigits: 0,
  });
}

function formatMoneyDraft(value: number) {
  return value > 0 ? formatPlainMoney(value) : '';
}

function parseMoneyInput(value: string) {
  const digits = value.replace(/\D/g, '');
  return digits ? Number(digits) : 0;
}

function selectInputText(event: FocusEvent<HTMLInputElement>) {
  window.requestAnimationFrame(() => event.target.select());
}
