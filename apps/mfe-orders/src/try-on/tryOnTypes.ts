import type { TryOnType } from './OverlayCanvas';

export type { TryOnType };

export type TryOnConfig = {
  type: TryOnType;
  color: string;
  label?: string;
  swatches?: string[];
};

export const TRY_ON_LABELS: Record<TryOnType, string> = {
  lipstick: 'Son môi',
  eyeshadow: 'Phấn mắt',
  blush: 'Phấn má',
};

export const DEFAULT_OPACITY: Record<TryOnType, number> = {
  lipstick: 0.6,
  eyeshadow: 0.45,
  blush: 0.35,
};
