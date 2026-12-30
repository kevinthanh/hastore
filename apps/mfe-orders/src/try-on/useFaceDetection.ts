import { useCallback, useEffect, useRef, useState } from 'react';

// MediaPipe types (loaded via CDN script, not npm -- avoids 3MB bundle hit in MFE)
declare global {
  interface Window {
    FaceMesh?: new (config: FaceMeshConfig) => FaceMeshInstance;
    Camera?: new (video: HTMLVideoElement, config: CameraConfig) => CameraInstance;
  }
}

type FaceMeshConfig = {
  locateFile: (file: string) => string;
};

type FaceMeshResults = {
  multiFaceLandmarks?: Array<Array<{ x: number; y: number; z: number }>>;
  image?: HTMLVideoElement;
};

export type FaceMeshInstance = {
  setOptions: (options: Record<string, unknown>) => void;
  onResults: (callback: (results: FaceMeshResults) => void) => void;
  send: (inputs: { image: HTMLVideoElement | HTMLImageElement | HTMLCanvasElement }) => Promise<void>;
  close: () => void;
};

type CameraConfig = {
  onFrame: () => Promise<void>;
  width: number;
  height: number;
};

type CameraInstance = {
  start: () => Promise<void>;
  stop: () => void;
};

export type FaceLandmarks = Array<{ x: number; y: number; z: number }>;

export type UseFaceDetectionReturn = {
  landmarks: FaceLandmarks | null;
  isReady: boolean;
  isLoading: boolean;
  error: string | null;
  start: (video: HTMLVideoElement) => Promise<void>;
  stop: () => void;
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

async function loadMediaPipe(): Promise<void> {
  await loadScript(`${MEDIAPIPE_CDN}/face_mesh.js`);
  // Wait for FaceMesh constructor to be available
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
}

export function useFaceDetection(): UseFaceDetectionReturn {
  const faceMeshRef = useRef<FaceMeshInstance | null>(null);
  const cameraRef = useRef<CameraInstance | null>(null);
  const landmarksRef = useRef<FaceLandmarks | null>(null);
  const [landmarks, setLandmarks] = useState<FaceLandmarks | null>(null);
  const [isReady, setIsReady] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const stop = useCallback(() => {
    cameraRef.current?.stop();
    faceMeshRef.current?.close();
    cameraRef.current = null;
    faceMeshRef.current = null;
    landmarksRef.current = null;
    setLandmarks(null);
    setIsReady(false);
  }, []);

  const start = useCallback(
    async (video: HTMLVideoElement) => {
      if (faceMeshRef.current) return;

      setIsLoading(true);
      setError(null);

      try {
        await loadMediaPipe();

        const faceMesh = new window.FaceMesh!({
          locateFile: (file) => `${MEDIAPIPE_CDN}/${file}`,
        });

        faceMesh.setOptions({
          maxNumFaces: 1,
          refineLandmarks: true,
          minDetectionConfidence: 0.5,
          minTrackingConfidence: 0.5,
        });

        faceMesh.onResults((results) => {
          const detected = results.multiFaceLandmarks?.[0] ?? null;
          // Only trigger re-render when landmarks actually change (face found/lost)
          if (detected !== landmarksRef.current) {
            landmarksRef.current = detected;
            setLandmarks(detected);
          }
        });

        faceMeshRef.current = faceMesh;

        // Use Camera helper for RAF-synced frame feeding
        await loadScript(`${MEDIAPIPE_CDN}/../camera_utils/camera_utils.js`);

        if (window.Camera) {
          const camera = new window.Camera(video, {
            onFrame: async () => {
              if (faceMeshRef.current) {
                await faceMeshRef.current.send({ image: video });
              }
            },
            width: video.videoWidth || 1280,
            height: video.videoHeight || 720,
          });

          cameraRef.current = camera;
          await camera.start();
        } else {
          // Fallback: manual RAF loop
          let rafId: number;
          const loop = async () => {
            if (faceMeshRef.current && video.readyState >= 2) {
              await faceMeshRef.current.send({ image: video });
            }
            rafId = requestAnimationFrame(() => void loop());
          };
          rafId = requestAnimationFrame(() => void loop());

          cameraRef.current = {
            start: async () => {},
            stop: () => cancelAnimationFrame(rafId),
          };
        }

        setIsReady(true);
      } catch (err) {
        setError('Không thể tải model nhận diện khuôn mặt. Kiểm tra kết nối mạng.');
        console.error('[useFaceDetection]', err);
      } finally {
        setIsLoading(false);
      }
    },
    [],
  );

  useEffect(() => stop, [stop]);

  return { landmarks, isReady, isLoading, error, start, stop };
}
