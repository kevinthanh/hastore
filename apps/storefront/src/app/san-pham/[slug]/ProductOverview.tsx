'use client';

import { Button, InputNumber, message, Radio } from 'antd';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import type { ProductDetail } from '@/lib/api';
import { addToCart, MAX_QUANTITY } from '@/lib/cart';
import { formatPrice, getDiscountPercent } from '@/lib/format';
import styles from './page.module.css';

export function ProductOverview({ product }: { product: ProductDetail }) {
  const { variations } = product;
  // Chọn sẵn biến thể có giá đang hiển thị ở danh sách sản phẩm.
  const [variationId, setVariationId] = useState(
    () => variations.find((item) => item.price === product.price && item.inStock === product.inStock)?.id,
  );
  const [selectedImage, setSelectedImage] = useState(product.images[0] ?? product.imageUrl);

  const [quantity, setQuantity] = useState(1);
  const [messageApi, messageHolder] = message.useMessage();
  const router = useRouter();

  const offer = variations.find((item) => item.id === variationId) ?? product;
  const discount = getDiscountPercent(offer);
  const images = [...new Set([...product.images, ...variations.map((item) => item.imageUrl)])].filter(
    (image) => image !== null,
  );

  function handleVariationChange(id: string) {
    setVariationId(id);
    const image = variations.find((item) => item.id === id)?.imageUrl;
    if (image) setSelectedImage(image);
  }

  // Sản phẩm có biến thể thì phải chọn một biến thể mới mua được.
  const canBuy = offer.inStock && (!variations.length || Boolean(variationId));

  function addSelected(selected?: boolean) {
    addToCart({ productId: product.id, variationId: variationId ?? null, quantity, selected });
  }

  return (
    <section className={`card ${styles.overview}`}>
      <div>
        <div className={styles.mainImage}>{selectedImage ? <img src={selectedImage} alt={product.name} /> : null}</div>
        {images.length > 1 ? (
          <div className={styles.thumbnails}>
            {images.map((image, index) => (
              <button
                key={image}
                type="button"
                aria-label={`Xem ảnh ${index + 1}`}
                aria-pressed={image === selectedImage}
                className={styles.thumbnail}
                onClick={() => setSelectedImage(image)}
              >
                <img src={image} alt="" />
              </button>
            ))}
          </div>
        ) : null}
      </div>
      <div className={styles.info}>
        {product.brand ? (
          <div>
            Thương hiệu: <strong>{product.brand}</strong>
          </div>
        ) : null}
        <h1 className={styles.name}>{product.name}</h1>
        <div className={styles.priceBox}>
          <span className={styles.price}>{formatPrice(offer.price)}</span>
          {discount > 0 ? <span className={styles.discount}>-{discount}%</span> : null}
          {offer.originalPrice === null ? null : <del>{formatPrice(offer.originalPrice)}</del>}
        </div>
        {variations.length ? (
          <div>
            <div className={styles.label}>{variations[0].attributes.map((item) => item.name).join(' / ')}</div>
            <Radio.Group
              className={styles.variations}
              optionType="button"
              options={variations.map((item) => ({
                label: item.attributes.map((attribute) => attribute.option).join(' / '),
                value: item.id,
              }))}
              value={variationId}
              onChange={(event) => handleVariationChange(event.target.value)}
            />
          </div>
        ) : null}
        <div className={offer.inStock ? styles.inStock : styles.outOfStock}>
          {offer.inStock ? 'Còn hàng' : 'Hết hàng'}
        </div>
        <div>
          <div className={styles.label}>Số lượng</div>
          <InputNumber
            aria-label="Số lượng"
            min={1}
            max={MAX_QUANTITY}
            precision={0}
            value={quantity}
            onChange={(value) => setQuantity(value ?? 1)}
          />
        </div>
        <div className={styles.actions}>
          <Button
            disabled={!canBuy}
            size="large"
            onClick={() => {
              addSelected();
              messageApi.success('Đã thêm vào giỏ hàng');
            }}
          >
            Thêm vào giỏ hàng
          </Button>
          <Button
            disabled={!canBuy}
            size="large"
            type="primary"
            onClick={() => {
              // Mua ngay thì món này được tick sẵn trong giỏ.
              addSelected(true);
              router.push('/gio-hang');
            }}
          >
            Mua ngay
          </Button>
        </div>
      </div>
      {messageHolder}
    </section>
  );
}
