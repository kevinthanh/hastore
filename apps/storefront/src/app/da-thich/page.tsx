import type { Metadata } from 'next';
import { FavoritesView } from './FavoritesView';

export const metadata: Metadata = { title: 'Sản phẩm đã thích' };

export default function FavoritesPage() {
  return <FavoritesView />;
}
