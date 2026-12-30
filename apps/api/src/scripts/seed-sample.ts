import 'dotenv/config';
import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { loadConfig } from '../config/env.js';
import { createPrisma } from '../database/prisma.js';
import { deriveStockStatus, normalizeSearchText } from '../modules/products/product-pricing.js';
import { UPLOAD_URL_PREFIX } from '../modules/uploads/uploads.routes.js';

// Dữ liệu mẫu để dựng giao diện. Thương hiệu và sản phẩm đều là hư cấu.
// Mọi sản phẩm mẫu có SKU bắt đầu bằng SAMPLE_SKU_PREFIX, xóa bằng: pnpm seed:sample --remove
const SAMPLE_SKU_PREFIX = 'MAU-';

type SampleCategory = { name: string; slug: string; children?: string[] };
type SampleProduct = {
  name: string;
  category: string;
  brand: string;
  price: number;
  salePrice?: number;
  stock?: number;
  status?: string;
  options?: { name: string; values: string[] };
};

const categories: SampleCategory[] = [
  { name: 'Trang điểm mặt', slug: 'trang-diem-mat', children: ['Kem nền', 'Phấn phủ', 'Phấn má', 'Bắt sáng'] },
  { name: 'Trang điểm mắt', slug: 'trang-diem-mat-mi-may', children: ['Phấn mắt', 'Mascara', 'Kẻ mày'] },
  { name: 'Son môi', slug: 'son-moi', children: ['Son kem', 'Son thỏi', 'Son dưỡng'] },
  { name: 'Chăm sóc da', slug: 'cham-soc-da', children: ['Serum', 'Kem dưỡng', 'Mặt nạ'] },
  { name: 'Chống nắng', slug: 'chong-nang' },
  { name: 'Làm sạch, tẩy trang', slug: 'lam-sach-tay-trang' },
  { name: 'Chăm sóc tóc', slug: 'cham-soc-toc' },
  { name: 'Chăm sóc cơ thể', slug: 'cham-soc-co-the' },
  { name: 'Nước hoa', slug: 'nuoc-hoa' },
  { name: 'Dụng cụ làm đẹp', slug: 'dung-cu-lam-dep' },
];

const shades = (...values: string[]) => ({ name: 'Màu', values });
const volumes = (...values: string[]) => ({ name: 'Dung tích', values });

const products: SampleProduct[] = [
  { name: 'Kem nền mỏng nhẹ Daily Skin 30ml', category: 'Kem nền', brand: 'Lumira Mẫu', price: 285000, salePrice: 229000, options: shades('Sáng', 'Tự nhiên', 'Trung bình') },
  { name: 'Cushion che phủ Soft Glow', category: 'Kem nền', brand: 'Hana Mẫu', price: 420000, options: shades('21', '23') },
  { name: 'Phấn phủ bột kiềm dầu 10g', category: 'Phấn phủ', brand: 'Lumira Mẫu', price: 195000, salePrice: 156000 },
  { name: 'Phấn má dạng kem Peach Cloud', category: 'Phấn má', brand: 'Mochi Mẫu', price: 149000, options: shades('Hồng đào', 'Cam đất', 'Hồng sữa') },
  { name: 'Bắt sáng dạng lỏng Dewy Drop', category: 'Bắt sáng', brand: 'Mochi Mẫu', price: 175000, salePrice: 139000 },
  { name: 'Bảng phấn mắt 9 ô Rose Garden', category: 'Phấn mắt', brand: 'Hana Mẫu', price: 350000, salePrice: 279000 },
  { name: 'Mascara cong mi lâu trôi', category: 'Mascara', brand: 'Lumira Mẫu', price: 189000 },
  { name: 'Chì kẻ mày hai đầu', category: 'Kẻ mày', brand: 'Mochi Mẫu', price: 89000, options: shades('Nâu sáng', 'Nâu xám', 'Đen') },
  { name: 'Son kem lì Velvet Matte', category: 'Son kem', brand: 'Mochi Mẫu', price: 169000, salePrice: 129000, options: shades('Đỏ gạch', 'Hồng đất', 'Cam cháy', 'Đỏ rượu') },
  { name: 'Son bóng Juicy Tint', category: 'Son kem', brand: 'Hana Mẫu', price: 145000, options: shades('Hồng trong', 'Đỏ cherry') },
  { name: 'Son thỏi mềm môi Classic', category: 'Son thỏi', brand: 'Lumira Mẫu', price: 239000, options: shades('Đỏ thuần', 'Hồng nude') },
  { name: 'Son dưỡng có màu Berry', category: 'Son dưỡng', brand: 'Mochi Mẫu', price: 79000, salePrice: 65000 },
  { name: 'Serum Niacinamide sáng da 30ml', category: 'Serum', brand: 'Derma Mẫu', price: 320000, salePrice: 259000 },
  { name: 'Serum Hyaluronic cấp ẩm', category: 'Serum', brand: 'Derma Mẫu', price: 290000, options: volumes('30ml', '50ml') },
  { name: 'Kem dưỡng ẩm phục hồi 50ml', category: 'Kem dưỡng', brand: 'Derma Mẫu', price: 365000 },
  { name: 'Gel dưỡng trà xanh dịu da', category: 'Kem dưỡng', brand: 'An Nhiên Mẫu', price: 210000, salePrice: 168000 },
  { name: 'Mặt nạ giấy cấp nước hộp 10 miếng', category: 'Mặt nạ', brand: 'An Nhiên Mẫu', price: 180000, salePrice: 126000 },
  { name: 'Mặt nạ đất sét sạch sâu 100g', category: 'Mặt nạ', brand: 'An Nhiên Mẫu', price: 225000 },
  { name: 'Kem chống nắng nâng tông SPF50+ 50ml', category: 'Chống nắng', brand: 'Derma Mẫu', price: 310000, salePrice: 248000 },
  { name: 'Sữa chống nắng cho da dầu SPF50+', category: 'Chống nắng', brand: 'Hana Mẫu', price: 275000, options: volumes('30ml', '60ml') },
  { name: 'Xịt chống nắng toàn thân 150ml', category: 'Chống nắng', brand: 'An Nhiên Mẫu', price: 240000, stock: 0 },
  { name: 'Nước tẩy trang dịu nhẹ', category: 'Làm sạch, tẩy trang', brand: 'Derma Mẫu', price: 165000, salePrice: 132000, options: volumes('200ml', '400ml') },
  { name: 'Sữa rửa mặt tạo bọt 150ml', category: 'Làm sạch, tẩy trang', brand: 'An Nhiên Mẫu', price: 135000 },
  { name: 'Dầu tẩy trang hoa trà 200ml', category: 'Làm sạch, tẩy trang', brand: 'Hana Mẫu', price: 260000, salePrice: 215000 },
  { name: 'Dầu gội bưởi giảm gãy rụng 300ml', category: 'Chăm sóc tóc', brand: 'An Nhiên Mẫu', price: 185000 },
  { name: 'Tinh dầu dưỡng tóc Argan 80ml', category: 'Chăm sóc tóc', brand: 'Lumira Mẫu', price: 220000, salePrice: 175000 },
  { name: 'Sữa tắm hương hoa nhài 500ml', category: 'Chăm sóc cơ thể', brand: 'An Nhiên Mẫu', price: 159000 },
  { name: 'Dưỡng thể sáng da 250ml', category: 'Chăm sóc cơ thể', brand: 'Hana Mẫu', price: 198000, salePrice: 149000 },
  { name: 'Nước hoa hương hoa hồng', category: 'Nước hoa', brand: 'Lumira Mẫu', price: 590000, options: volumes('30ml', '50ml') },
  { name: 'Nước hoa bỏ túi hương trà trắng 10ml', category: 'Nước hoa', brand: 'Mochi Mẫu', price: 190000 },
  { name: 'Bộ cọ trang điểm 8 cây', category: 'Dụng cụ làm đẹp', brand: 'Mochi Mẫu', price: 320000, salePrice: 249000 },
  { name: 'Mút tán nền giọt nước', category: 'Dụng cụ làm đẹp', brand: 'Mochi Mẫu', price: 59000 },
  { name: 'Sản phẩm mẫu đang soạn, không hiện trên web', category: 'Dụng cụ làm đẹp', brand: 'Mochi Mẫu', price: 99000, status: 'draft' },
];

const config = loadConfig();
const prisma = createPrisma();

await prisma.product.deleteMany({ where: { sku: { startsWith: SAMPLE_SKU_PREFIX } } });

if (process.argv.includes('--remove')) {
  console.log('Đã xóa sản phẩm mẫu. Danh mục được giữ lại.');
} else {
  await seedCategories();
  await seedProducts();
  console.log(`Đã tạo ${await prisma.category.count()} danh mục và ${products.length} sản phẩm mẫu.`);
}

await prisma.$disconnect();

async function seedCategories() {
  for (const [index, category] of categories.entries()) {
    const parent = await prisma.category.upsert({
      where: { slug: category.slug },
      update: {},
      create: { name: category.name, slug: category.slug, sortOrder: index },
    });

    for (const [childIndex, name] of (category.children ?? []).entries()) {
      await prisma.category.upsert({
        where: { slug: slugify(name) },
        update: {},
        create: { name, slug: slugify(name), parentId: parent.id, sortOrder: childIndex },
      });
    }
  }
}

async function seedProducts() {
  const uploadRoot = path.resolve(config.uploadDir);
  await mkdir(uploadRoot, { recursive: true });

  for (const [index, product] of products.entries()) {
    const sku = `${SAMPLE_SKU_PREFIX}${String(index + 1).padStart(3, '0')}`;
    const fileName = `${sku.toLowerCase()}.svg`;
    const imageUrl = `${UPLOAD_URL_PREFIX}${fileName}`;
    const stockQuantity = product.stock ?? 50;
    const pricing = {
      regularPrice: product.price,
      salePrice: product.salePrice ?? null,
      costPrice: Math.round(product.price * 0.6),
      stockQuantity,
      stockStatus: deriveStockStatus(true, stockQuantity, 'instock'),
    };
    await writeFile(path.join(uploadRoot, fileName), buildImage(product, index));

    await prisma.product.create({
      data: {
        ...pricing,
        sku,
        name: product.name,
        slug: `${slugify(product.name)}-mau`,
        type: product.options ? 'variable' : 'simple',
        status: product.status ?? 'publish',
        description: `${product.name} là sản phẩm mẫu dùng để dựng giao diện, không phải hàng bán thật.`,
        category: product.category,
        brand: product.brand,
        imageUrl,
        images: [imageUrl],
        variations: {
          create: (product.options?.values ?? []).map((value, optionIndex) => ({
            ...pricing,
            sku: `${sku}-${optionIndex + 1}`,
            attributes: [{ name: product.options?.name, option: value }],
            sortOrder: optionIndex,
          })),
        },
      },
    });
  }
}

function buildImage(product: SampleProduct, index: number) {
  const hue = (330 + index * 23) % 360;

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 600 600">
  <rect width="600" height="600" fill="hsl(${hue} 70% 95%)"/>
  <rect x="250" y="120" width="100" height="90" rx="12" fill="hsl(${hue} 45% 45%)"/>
  <rect x="200" y="200" width="200" height="280" rx="28" fill="hsl(${hue} 60% 72%)"/>
  <rect x="200" y="290" width="200" height="100" fill="#ffffff" opacity="0.85"/>
  <text x="300" y="350" text-anchor="middle" font-family="Roboto, Arial, sans-serif" font-size="24" fill="#333333">${product.brand}</text>
</svg>
`;
}

function slugify(value: string) {
  return normalizeSearchText(value).replace(/\s+/g, '-');
}
