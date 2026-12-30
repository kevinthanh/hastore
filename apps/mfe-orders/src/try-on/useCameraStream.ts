import { useCallback, useEffect, useRef, useState } from 'react';

export type CameraStreamState = {
  stream: MediaStream | null;
  error: string | null;
  isLoading: boolean;
  isActive: boolean;
};

export type UseCameraStreamReturn = CameraStreamState & {
  videoRef: React.RefObject<HTMLVideoElement | null>;
  start: () => Promise<void>;
  stop: () => void;
};

export function useCameraStream(): UseCameraStreamReturn {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const [state, setState] = useState<CameraStreamState>({
    stream: null,
    error: null,
    isLoading: false,
    isActive: false,
  });

  const stop = useCallback(() => {
    streamRef.current?.getTracks().forEach((track) => track.stop());
    streamRef.current = null;
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
    setState({ stream: null, error: null, isLoading: false, isActive: false });
  }, []);

  const start = useCallback(async () => {
    if (streamRef.current) return;

    setState((prev) => ({ ...prev, isLoading: true, error: null }));

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'user', width: { ideal: 1280 }, height: { ideal: 720 } },
        audio: false,
      });

      streamRef.current = stream;

      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        await videoRef.current.play();
      }

      setState({ stream, error: null, isLoading: false, isActive: true });
    } catch (err) {
      const message =
        err instanceof DOMException && err.name === 'NotAllowedError'
          ? 'Vui lòng cấp quyền truy cập camera để sử dụng tính năng thử sản phẩm.'
          : 'Không thể khởi động camera. Vui lòng kiểm tra lại thiết bị.';

      setState({ stream: null, error: message, isLoading: false, isActive: false });
    }
  }, []);

  // Cleanup on unmount
  useEffect(() => stop, [stop]);

  return { ...state, videoRef, start, stop };
}
