import { useEffect, useRef } from 'react';
import type { FaceLandmarks } from './useFaceDetection';
import { drawBlush, drawEyeshadow, drawLipstick } from './faceRegions';

export type TryOnType = 'lipstick' | 'eyeshadow' | 'blush';

type OverlayCanvasProps = {
  videoRef: React.RefObject<HTMLVideoElement | null>;
  landmarks: FaceLandmarks | null;
  type: TryOnType;
  color: string;
  opacity: number;
};

export function OverlayCanvas({ videoRef, landmarks, type, color, opacity }: OverlayCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    const video = videoRef.current;
    if (!canvas || !video) return;

    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const w = canvas.width;
    const h = canvas.height;

    ctx.clearRect(0, 0, w, h);

    if (!landmarks) return;

    switch (type) {
      case 'lipstick':
        drawLipstick(ctx, landmarks, color, opacity, w, h);
        break;
      case 'eyeshadow':
        drawEyeshadow(ctx, landmarks, color, opacity, w, h);
        break;
      case 'blush':
        drawBlush(ctx, landmarks, color, opacity, w, h);
        break;
    }
  }, [videoRef, landmarks, type, color, opacity]);

  useEffect(() => {
    const canvas = canvasRef.current;
    const video = videoRef.current;
    if (!canvas || !video) return;

    const syncSize = () => {
      canvas.width = video.videoWidth || 1280;
      canvas.height = video.videoHeight || 720;
    };

    video.addEventListener('loadedmetadata', syncSize);
    syncSize();
    return () => video.removeEventListener('loadedmetadata', syncSize);
  }, [videoRef]);

  return (
    <canvas
      ref={canvasRef}
      style={{
        position: 'absolute',
        inset: 0,
        width: '100%',
        height: '100%',
        pointerEvents: 'none',
      }}
    />
  );
}
