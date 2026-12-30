import { useState } from 'react';
import { Card, Col, Flex, Row, Tag, Typography } from 'antd';
import { TryOnButton, type TryOnConfig } from './try-on';

const { Text, Title } = Typography;

const PLACEHOLDER_IMG =
  "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='300' height='300' viewBox='0 0 300 300'%3E%3Crect width='300' height='300' fill='%23f0f0f0'/%3E%3Ctext x='150' y='140' font-size='56' text-anchor='middle' dominant-baseline='middle' fill='%23bbb'%3E%F0%9F%92%84%3C/text%3E%3Ctext x='150' y='195' font-size='14' text-anchor='middle' fill='%23bbb' font-family='sans-serif'%3EKh%C3%B4ng c%C3%B3 %E1%BA%A3nh%3C/text%3E%3C/svg%3E";

type DemoProduct = {
  id: string;
  name: string;
  category: string;
  price: string;
  imageUrl: string;
  tryOnConfig: TryOnConfig;
};

const DEMO_PRODUCTS: DemoProduct[] = [
  {
    id: 'lip-1',
    name: 'Son lì đỏ Ruby',
    category: 'Son môi',
    price: '320.000đ',
    imageUrl: 'https://images.unsplash.com/photo-1586495777744-4e6232bf2b42?w=300&h=300&fit=crop',
    tryOnConfig: {
      type: 'lipstick',
      color: '#c0392b',
      swatches: ['#c0392b', '#8B0000', '#FF6B6B', '#C71585', '#4a0000'],
    },
  },
  {
    id: 'lip-2',
    name: 'Son hồng Coral Bliss',
    category: 'Son môi',
    price: '285.000đ',
    imageUrl: 'https://images.unsplash.com/photo-1556228578-8c89e6adf883?w=300&h=300&fit=crop',
    tryOnConfig: {
      type: 'lipstick',
      color: '#FF6B6B',
      swatches: ['#FF6B6B', '#e91e8c', '#FFB6C1', '#FF1493', '#DB7093'],
    },
  },
  {
    id: 'eye-1',
    name: 'Phấn mắt tím Smoky',
    category: 'Phấn mắt',
    price: '450.000đ',
    imageUrl: 'https://images.unsplash.com/photo-1512496015851-a90fb38ba796?w=300&h=300&fit=crop',
    tryOnConfig: {
      type: 'eyeshadow',
      color: '#8e44ad',
      swatches: ['#8e44ad', '#2c3e50', '#8B4513', '#696969', '#4B0082'],
    },
  },
  {
    id: 'eye-2',
    name: 'Phấn mắt nâu Natural',
    category: 'Phấn mắt',
    price: '390.000đ',
    imageUrl: 'https://images.unsplash.com/photo-1522335789203-aabd1fc54bc9?w=300&h=300&fit=crop',
    tryOnConfig: {
      type: 'eyeshadow',
      color: '#795548',
      swatches: ['#795548', '#4E342E', '#BCAAA4', '#6D4C41', '#3E2723'],
    },
  },
  {
    id: 'blush-1',
    name: 'Phấn má hồng Peach Glow',
    category: 'Phấn má',
    price: '210.000đ',
    imageUrl: 'https://images.unsplash.com/photo-1631214524020-3c69b4b27c7a?w=300&h=300&fit=crop',
    tryOnConfig: {
      type: 'blush',
      color: '#FFB347',
      swatches: ['#FFB347', '#e91e8c', '#FF6B6B', '#FA8072', '#FFC0CB'],
    },
  },
  {
    id: 'blush-2',
    name: 'Phấn má đỏ Berry Flush',
    category: 'Phấn má',
    price: '195.000đ',
    imageUrl: 'https://images.unsplash.com/photo-1570194065650-d99fb4d8b75e?w=300&h=300&fit=crop',
    tryOnConfig: {
      type: 'blush',
      color: '#e91e8c',
      swatches: ['#e91e8c', '#C71585', '#FF69B4', '#DB7093', '#FFB6C1'],
    },
  },
];

const CATEGORY_COLORS: Record<string, string> = {
  'Son môi': 'red',
  'Phấn mắt': 'purple',
  'Phấn má': 'pink',
};

export function TryOnDemoView() {
  const [activeCategory, setActiveCategory] = useState<string | null>(null);

  const categories = [...new Set(DEMO_PRODUCTS.map((p) => p.category))];
  const filtered = activeCategory
    ? DEMO_PRODUCTS.filter((p) => p.category === activeCategory)
    : DEMO_PRODUCTS;

  return (
    <section className="orders-mfe">
      <Flex vertical gap={20}>
        <div>
          <Title level={4} style={{ margin: 0 }}>
            Virtual Try-On
          </Title>
          <Text type="secondary">
            Thử sản phẩm mỹ phẩm trực tiếp qua camera - toàn bộ xử lý trên trình duyệt, không lưu trữ.
          </Text>
        </div>

        {/* Category filter */}
        <Flex gap={8} wrap="wrap">
          <Tag
            color={activeCategory === null ? 'blue' : 'default'}
            onClick={() => setActiveCategory(null)}
            style={{ cursor: 'pointer', padding: '4px 12px', fontSize: 13 }}
          >
            Tất cả
          </Tag>
          {categories.map((cat) => (
            <Tag
              color={activeCategory === cat ? CATEGORY_COLORS[cat] ?? 'blue' : 'default'}
              key={cat}
              onClick={() => setActiveCategory(cat)}
              style={{ cursor: 'pointer', padding: '4px 12px', fontSize: 13 }}
            >
              {cat}
            </Tag>
          ))}
        </Flex>

        <Row gutter={[16, 16]}>
          {filtered.map((product) => (
            <Col key={product.id} lg={8} md={12} sm={12} xs={24}>
              <DemoProductCard product={product} />
            </Col>
          ))}
        </Row>
      </Flex>
    </section>
  );
}

function DemoProductCard({ product }: { product: DemoProduct }) {
  return (
    <Card
      cover={
        <div style={{ aspectRatio: '1/1', overflow: 'hidden', background: '#f5f5f5' }}>
          <img
            alt={product.name}
            src={product.imageUrl}
            style={{ width: '100%', height: '100%', objectFit: 'cover' }}
            onError={(e) => {
              e.currentTarget.onerror = null;
              e.currentTarget.src = PLACEHOLDER_IMG;
            }}
          />
        </div>
      }
      hoverable
      size="small"
    >
      <Flex vertical gap={8}>
        <div>
          <Tag color={CATEGORY_COLORS[product.category] ?? 'default'} style={{ marginBottom: 4 }}>
            {product.category}
          </Tag>
          <div>
            <Text strong style={{ fontSize: 14 }}>
              {product.name}
            </Text>
          </div>
          <Text type="secondary">{product.price}</Text>
        </div>

        {/* Color swatches preview */}
        <Flex gap={4}>
          {product.tryOnConfig.swatches?.map((color) => (
            <div
              key={color}
              style={{
                width: 16,
                height: 16,
                borderRadius: '50%',
                background: color,
                border: '1px solid rgba(0,0,0,0.12)',
              }}
            />
          ))}
        </Flex>

        <TryOnButton config={product.tryOnConfig} productName={product.name} />
      </Flex>
    </Card>
  );
}
