import { useEffect, useMemo, useState, type ChangeEvent, type FocusEvent } from 'react';
import {
  Button,
  Card,
  Col,
  Input,
  InputNumber,
  Row,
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

const STORAGE_KEY = 'hastore.tiktok.profit-calculator.v1';

type TikTokFeeConfig = {
  platformCommissionRate: number;
  transactionFeeRate: number;
  orderProcessingFee: number;
  sellerShippingFee: number;
  voucherExtraRate: number;
  voucherExtraPlusRate: number;
  affiliateFeeRate: number;
  adsFeeRate: number;
  sellerVoucherFee: number;
  flashSaleRegistrationFee: number;
  otherAdjustmentFee: number;
  operatingCostRate: number;
};

type CalculationInput = {
  costPrice: number;
  sellingPrice: number;
};

type TikTokAmounts = {
  adsFee: number;
  affiliateFee: number;
  breakEvenPrice: number | null;
  feeBase: number;
  margin: number;
  operatingCost: number;
  percentageRateTotal: number;
  platformCommissionFee: number;
  profit: number;
  remainingBeforeCost: number;
  tiktokFee: number;
  totalCost: number;
  totalFeeAndCost: number;
  transactionFee: number;
  voucherExtraFee: number;
  voucherExtraPlusFee: number;
};

type BreakdownRow = {
  key: string;
  label: string;
  formula: string;
  valueWithAffiliate: number;
  valueWithoutAffiliate: number;
};

const defaultConfig: TikTokFeeConfig = {
  platformCommissionRate: 0,
  transactionFeeRate: 6,
  orderProcessingFee: 3000,
  sellerShippingFee: 0,
  voucherExtraRate: 0,
  voucherExtraPlusRate: 0,
  affiliateFeeRate: 0,
  adsFeeRate: 0,
  sellerVoucherFee: 0,
  flashSaleRegistrationFee: 0,
  otherAdjustmentFee: 0,
  operatingCostRate: 0,
};

const defaultInput: CalculationInput = {
  costPrice: 0,
  sellingPrice: 0,
};

type ProfitCalculatorViewProps = {
  embedded?: boolean;
};

export function TikTokProfitCalculatorView({ embedded = false }: ProfitCalculatorViewProps = {}) {
  const [config, setConfig] = useState<TikTokFeeConfig>(() => readStoredConfig());
  const [input, setInput] = useState<CalculationInput>(defaultInput);

  useEffect(() => {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(config));
  }, [config]);

  const result = useMemo(() => {
    const amounts = calculateTikTokAmounts(input, config);
    const amountsWithoutAffiliate = calculateTikTokAmounts(input, { ...config, affiliateFeeRate: 0 });

    const rows: BreakdownRow[] = [
      {
        key: 'costPrice',
        label: 'Giá vốn',
        formula: 'Theo sản phẩm',
        valueWithAffiliate: input.costPrice,
        valueWithoutAffiliate: input.costPrice,
      },
      {
        key: 'platformCommissionRate',
        label: 'Phí hoa hồng nền tảng',
        formula: `${formatRate(config.platformCommissionRate)} x giá bán`,
        valueWithAffiliate: amounts.platformCommissionFee,
        valueWithoutAffiliate: amountsWithoutAffiliate.platformCommissionFee,
      },
      {
        key: 'transactionFeeRate',
        label: 'Phí thanh toán',
        formula: `${formatRate(config.transactionFeeRate)} x giá bán`,
        valueWithAffiliate: amounts.transactionFee,
        valueWithoutAffiliate: amountsWithoutAffiliate.transactionFee,
      },
      {
        key: 'orderProcessingFee',
        label: 'Phí hoàn hàng',
        formula: 'Theo đơn',
        valueWithAffiliate: config.orderProcessingFee,
        valueWithoutAffiliate: config.orderProcessingFee,
      },
      {
        key: 'sellerShippingFee',
        label: 'Phí vận chuyển shop chịu',
        formula: 'Theo đơn',
        valueWithAffiliate: config.sellerShippingFee,
        valueWithoutAffiliate: config.sellerShippingFee,
      },
      {
        key: 'voucherExtraRate',
        label: 'Phí Voucher Extra',
        formula: `${formatRate(config.voucherExtraRate)} x giá bán`,
        valueWithAffiliate: amounts.voucherExtraFee,
        valueWithoutAffiliate: amountsWithoutAffiliate.voucherExtraFee,
      },
      {
        key: 'voucherExtraPlusRate',
        label: 'Phí Voucher Extra Plus',
        formula: `${formatRate(config.voucherExtraPlusRate)} x giá bán`,
        valueWithAffiliate: amounts.voucherExtraPlusFee,
        valueWithoutAffiliate: amountsWithoutAffiliate.voucherExtraPlusFee,
      },
      {
        key: 'affiliateFeeRate',
        label: 'Phí affiliate',
        formula: `${formatRate(config.affiliateFeeRate)} x giá bán`,
        valueWithAffiliate: amounts.affiliateFee,
        valueWithoutAffiliate: amountsWithoutAffiliate.affiliateFee,
      },
      {
        key: 'adsFeeRate',
        label: 'Phí quảng cáo',
        formula: `${formatRate(config.adsFeeRate)} x giá bán`,
        valueWithAffiliate: amounts.adsFee,
        valueWithoutAffiliate: amountsWithoutAffiliate.adsFee,
      },
      {
        key: 'sellerVoucherFee',
        label: 'Voucher/đồng tài trợ shop',
        formula: 'Theo đơn',
        valueWithAffiliate: config.sellerVoucherFee,
        valueWithoutAffiliate: config.sellerVoucherFee,
      },
      {
        key: 'flashSaleRegistrationFee',
        label: 'Phí đăng ký Flash Sale',
        formula: 'Theo đơn',
        valueWithAffiliate: config.flashSaleRegistrationFee,
        valueWithoutAffiliate: config.flashSaleRegistrationFee,
      },
      {
        key: 'otherAdjustmentFee',
        label: 'Phí/điều chỉnh khác',
        formula: 'Theo đơn',
        valueWithAffiliate: config.otherAdjustmentFee,
        valueWithoutAffiliate: config.otherAdjustmentFee,
      },
      {
        key: 'operatingCostRate',
        label: 'Đóng gói/vận hành',
        formula: `${formatRate(config.operatingCostRate)} x giá bán`,
        valueWithAffiliate: amounts.operatingCost,
        valueWithoutAffiliate: amountsWithoutAffiliate.operatingCost,
      },
    ].filter((row) => row.key === 'costPrice' || isConfiguredFee(row.key, config));

    return {
      ...amounts,
      withoutAffiliate: amountsWithoutAffiliate,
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
        title: 'Có affiliate',
        dataIndex: 'valueWithAffiliate',
        align: 'right',
        width: 150,
        render: (value: number) => <Text strong>{formatMoney(value)}</Text>,
      },
      {
        title: 'Không affiliate',
        dataIndex: 'valueWithoutAffiliate',
        align: 'right',
        width: 160,
        render: (value: number) => <Text strong>{formatMoney(value)}</Text>,
      },
    ],
    [],
  );

  const isProfit = result.profit >= 0;
  const isProfitWithoutAffiliate = result.withoutAffiliate.profit >= 0;

  function updateConfig(field: keyof TikTokFeeConfig, value: number | null) {
    setConfig((current) => ({ ...current, [field]: normalizeNumber(value) }));
  }

  function updateInput(field: keyof CalculationInput, value: number | null) {
    setInput((current) => ({ ...current, [field]: normalizeNumber(value) }));
  }

  function resetConfig() {
    setConfig(defaultConfig);
  }

  return (
    <section className="orders-mfe tiktok-calculator">
      {!embedded ? (
        <div className="calculator-header">
          <div>
            <Title level={4} className="page-title">
              <CalculatorOutlined className="title-icon" />
              Tính lãi TikTok Shop
            </Title>
            <Text type="secondary">
              Nhập giá vốn, giá bán và các loại phí TikTok Shop theo ngành hàng/tài khoản đang áp dụng.
            </Text>
          </div>
          <Tooltip title="Đặt lại thông số phí TikTok">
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
              title="Tổng phí có affiliate"
              value={result.totalFeeAndCost}
              formatter={(value) => formatMoney(Number(value))}
            />
          </Card>
        </Col>
        <Col lg={6} md={12} xs={24}>
          <Card className="stat-card calculator-result-card">
            <Statistic
              title="Lãi có affiliate"
              value={result.profit}
              formatter={(value) => formatMoney(Number(value))}
              valueStyle={{ color: isProfit ? '#12b76a' : '#ff4d4f' }}
            />
            <Tag color={isProfit ? 'green' : 'red'}>{isProfit ? 'Lãi' : 'Âm'}</Tag>
          </Card>
        </Col>
        <Col lg={6} md={12} xs={24}>
          <Card className="stat-card calculator-result-card">
            <Statistic
              title="Lãi không affiliate"
              value={result.withoutAffiliate.profit}
              formatter={(value) => formatMoney(Number(value))}
              valueStyle={{ color: isProfitWithoutAffiliate ? '#12b76a' : '#ff4d4f' }}
            />
            <Tag color={isProfitWithoutAffiliate ? 'green' : 'red'}>{isProfitWithoutAffiliate ? 'Lãi' : 'Âm'}</Tag>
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

          <Card className="orders-card calculator-config-card" title="Thông số phí TikTok">
            <div className="calculator-form-grid">
              <PercentField
                label="Phí hoa hồng nền tảng"
                onChange={(value) => updateConfig('platformCommissionRate', value)}
                value={config.platformCommissionRate}
              />
              <PercentField
                label="Phí thanh toán"
                onChange={(value) => updateConfig('transactionFeeRate', value)}
                value={config.transactionFeeRate}
              />
              <MoneyField
                label="Phí hoàn hàng"
                onChange={(value) => updateConfig('orderProcessingFee', value)}
                value={config.orderProcessingFee}
              />
              <MoneyField
                label="Phí vận chuyển shop chịu"
                onChange={(value) => updateConfig('sellerShippingFee', value)}
                value={config.sellerShippingFee}
              />
              <PercentField
                label="Phí Voucher Extra"
                onChange={(value) => updateConfig('voucherExtraRate', value)}
                value={config.voucherExtraRate}
              />
              <PercentField
                label="Phí Voucher Extra Plus"
                onChange={(value) => updateConfig('voucherExtraPlusRate', value)}
                value={config.voucherExtraPlusRate}
              />
              <PercentField
                label="Phí affiliate"
                onChange={(value) => updateConfig('affiliateFeeRate', value)}
                value={config.affiliateFeeRate}
              />
              <PercentField
                label="Phí quảng cáo"
                onChange={(value) => updateConfig('adsFeeRate', value)}
                value={config.adsFeeRate}
              />
              <MoneyField
                label="Voucher/đồng tài trợ shop"
                onChange={(value) => updateConfig('sellerVoucherFee', value)}
                value={config.sellerVoucherFee}
              />
              <MoneyField
                label="Phí đăng ký Flash Sale"
                onChange={(value) => updateConfig('flashSaleRegistrationFee', value)}
                value={config.flashSaleRegistrationFee}
              />
              <MoneyField
                label="Phí/điều chỉnh khác"
                onChange={(value) => updateConfig('otherAdjustmentFee', value)}
                value={config.otherAdjustmentFee}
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
              <Metric label="Tổng % có affiliate" value={`${formatNumber(result.percentageRateTotal)}%`} />
              <Metric label="Tổng % không affiliate" value={`${formatNumber(result.withoutAffiliate.percentageRateTotal)}%`} />
              <Metric label="Chênh lệch affiliate" value={formatMoney(result.affiliateFee)} />
            </div>

            <div className="orders-list calculator-breakdown">
              <Table<BreakdownRow>
                columns={breakdownColumns}
                dataSource={result.rows}
                pagination={false}
                rowKey="key"
                scroll={{ x: 720 }}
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
                      <Table.Summary.Cell align="right" index={3}>
                        <Text strong>{formatMoney(result.withoutAffiliate.totalCost)}</Text>
                      </Table.Summary.Cell>
                    </Table.Summary.Row>
                    <Table.Summary.Row>
                      <Table.Summary.Cell index={0}>
                        <Text strong>Lãi / âm</Text>
                      </Table.Summary.Cell>
                      <Table.Summary.Cell index={1} />
                      <Table.Summary.Cell align="right" index={2}>
                        <Text strong type={isProfit ? 'success' : 'danger'}>
                          {formatMoney(result.profit)}
                        </Text>
                      </Table.Summary.Cell>
                      <Table.Summary.Cell align="right" index={3}>
                        <Text strong type={isProfitWithoutAffiliate ? 'success' : 'danger'}>
                          {formatMoney(result.withoutAffiliate.profit)}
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

function calculateTikTokAmounts(input: CalculationInput, config: TikTokFeeConfig): TikTokAmounts {
  const feeBase = input.sellingPrice;
  const platformCommissionFee = feeBase * (config.platformCommissionRate / 100);
  const transactionFee = feeBase * (config.transactionFeeRate / 100);
  const voucherExtraFee = feeBase * (config.voucherExtraRate / 100);
  const voucherExtraPlusFee = feeBase * (config.voucherExtraPlusRate / 100);
  const affiliateFee = feeBase * (config.affiliateFeeRate / 100);
  const adsFee = feeBase * (config.adsFeeRate / 100);
  const operatingCost = feeBase * (config.operatingCostRate / 100);
  const percentageRateTotal =
    config.platformCommissionRate +
    config.transactionFeeRate +
    config.voucherExtraRate +
    config.voucherExtraPlusRate +
    config.affiliateFeeRate +
    config.adsFeeRate +
    config.operatingCostRate;
  const tiktokFee =
    platformCommissionFee +
    transactionFee +
    config.orderProcessingFee +
    config.sellerShippingFee +
    voucherExtraFee +
    voucherExtraPlusFee +
    affiliateFee +
    adsFee +
    config.sellerVoucherFee +
    config.flashSaleRegistrationFee +
    config.otherAdjustmentFee;
  const totalFeeAndCost = tiktokFee + operatingCost;
  const totalCost = input.costPrice + totalFeeAndCost;
  const remainingBeforeCost = input.sellingPrice - totalFeeAndCost;
  const profit = input.sellingPrice - totalCost;
  const margin = input.sellingPrice > 0 ? (profit / input.sellingPrice) * 100 : 0;
  const fixedFees =
    config.orderProcessingFee +
    config.sellerShippingFee +
    config.sellerVoucherFee +
    config.flashSaleRegistrationFee +
    config.otherAdjustmentFee;
  const breakEvenPrice =
    percentageRateTotal >= 100 ? null : (input.costPrice + fixedFees) / (1 - percentageRateTotal / 100);

  return {
    adsFee,
    affiliateFee,
    breakEvenPrice,
    feeBase,
    margin,
    operatingCost,
    percentageRateTotal,
    platformCommissionFee,
    profit,
    remainingBeforeCost,
    tiktokFee,
    totalCost,
    totalFeeAndCost,
    transactionFee,
    voucherExtraFee,
    voucherExtraPlusFee,
  };
}

function isConfiguredFee(key: string, config: TikTokFeeConfig) {
  return key in config && config[key as keyof TikTokFeeConfig] > 0;
}

function readStoredConfig(): TikTokFeeConfig {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return defaultConfig;
    const parsed = JSON.parse(raw) as Partial<TikTokFeeConfig> & Record<string, unknown>;
    return {
      platformCommissionRate: normalizeNumber(parsed.platformCommissionRate),
      transactionFeeRate:
        parsed.transactionFeeRate === undefined
          ? defaultConfig.transactionFeeRate
          : normalizeNumber(parsed.transactionFeeRate),
      orderProcessingFee:
        parsed.orderProcessingFee === undefined
          ? defaultConfig.orderProcessingFee
          : normalizeNumber(parsed.orderProcessingFee),
      sellerShippingFee: normalizeNumber(parsed.sellerShippingFee),
      voucherExtraRate: normalizeNumber(parsed.voucherExtraRate ?? parsed.sfpServiceFeeRate),
      voucherExtraPlusRate: normalizeNumber(parsed.voucherExtraPlusRate),
      affiliateFeeRate: normalizeNumber(
        parsed.affiliateFeeRate ??
          (normalizeNumber(parsed.affiliateCommissionRate) + normalizeNumber(parsed.affiliatePartnerCommissionRate)),
      ),
      adsFeeRate: normalizeNumber(parsed.adsFeeRate),
      sellerVoucherFee: normalizeNumber(parsed.sellerVoucherFee),
      flashSaleRegistrationFee: normalizeNumber(parsed.flashSaleRegistrationFee),
      otherAdjustmentFee: normalizeNumber(parsed.otherAdjustmentFee),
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
