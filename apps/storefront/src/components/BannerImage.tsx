import Link from 'next/link';
import type { Banner } from '@/lib/api';

export function BannerImage({ banner, className }: { banner: Banner; className?: string }) {
  const image = <img src={banner.imageUrl} alt={banner.title} className={className} />;

  if (!banner.linkUrl) return image;

  // Liên kết ra ngoài mở tab mới.
  return banner.linkUrl.startsWith('/') ? (
    <Link href={banner.linkUrl}>{image}</Link>
  ) : (
    <a href={banner.linkUrl} target="_blank" rel="noopener noreferrer">
      {image}
    </a>
  );
}
