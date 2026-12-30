import { useCallback, useRef, useState } from 'react';
import type { FaceMeshInstance } from './useFaceDetection';

type FaceMeshResults = {
  multiFaceLandmarks?: Array<Array<{ x: number; y: number; z: number }>>;
};

export type FaceLandmarks = Array<{ x: number; y: number; z: number }>;

export type UseImageFaceDetectionReturn = {
  isLoading: boolean;
  error: string | null;
  detect: (img: HTMLImageElement) => Promise<FaceLandmarks | null>;
};

const MEDIAPIPE_CDN = 'https://cdn.jsdelivr.net/npm/@mediapipe/face_mesh@0.4';

async function loadScript(src: string): Promise<void> {
  if (document.querySelector(`script[src="${src}"]`)) return;
  return new Promise((resolve, reject) => {
    const script = document.createElement('script');
    script.src = src;
    script.crossOrigin = 'anonymous';
    script.onload = () => resolve();
    script.onerror = () => reject(new Error(`Failed to load: ${src}`));
    document.head.appendChild(script);
  });
}

async function ensureFaceMesh(): Promise<FaceMeshInstance> {
  await loadScript(`${MEDIAPIPE_CDN}/face_mesh.js`);

  await new Promise<void>((resolve, reject) => {
    let attempts = 0;
    const poll = setInterval(() => {
      if (window.FaceMesh) {
        clearInterval(poll);
        resolve();
      } else if (++attempts > 50) {
        clearInterval(poll);
        reject(new Error('MediaPipe FaceMesh failed to initialize'));
      }
    }, 100);
  });

  const faceMesh = new window.FaceMesh!({
    locateFile: (f) => `${MEDIAPIPE_CDN}/${f}`,
  });

  faceMesh.setOptions({
    maxNumFaces: 1,
    refineLandmarks: true,
    minDetectionConfidence: 0.5,
    minTrackingConfidence: 0.5,
  });

  return faceMesh;
}

export function useImageFaceDetection(): UseImageFaceDetectionReturn {
  const faceMeshRef = useRef<FaceMeshInstance | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const detect = useCallback(async (img: HTMLImageElement): Promise<FaceLandmarks | null> => {
    setIsLoading(true);
    setError(null);

    try {
      if (!faceMeshRef.current) {
        faceMeshRef.current = await ensureFaceMesh();
      }

      const faceMesh = faceMeshRef.current;

      return await new Promise<FaceLandmarks | null>((resolve) => {
        faceMesh.onResults((results: FaceMeshResults) => {
          resolve(results.multiFaceLandmarks?.[0] ?? null);
        });
        void faceMesh.send({ image: img });
      });
    } catch (err) {
      const message = 'Không thể tải model nhận diện. Kiểm tra kết nối mạng.';
      setError(message);
      console.error('[useImageFaceDetection]', err);
      return null;
    } finally {
      setIsLoading(false);
    }
  }, []);

  return { isLoading, error, detect };
}
