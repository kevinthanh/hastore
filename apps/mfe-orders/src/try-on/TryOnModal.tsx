import { useCallback, useEffect, useRef, useState } from 'react';
import { Alert, Button, Flex, Modal, Segmented, Slider, Spin, Tooltip, Typography, Upload } from 'antd';
import CameraOutlined from '@ant-design/icons/es/icons/CameraOutlined';
import DownloadOutlined from '@ant-design/icons/es/icons/DownloadOutlined';
import InboxOutlined from '@ant-design/icons/es/icons/InboxOutlined';
import { useImageFaceDetection, type FaceLandmarks } from './useImageFaceDetection';
import { useCameraStream } from './useCameraStream';
import { drawBlush, drawEyeshadow, drawLipstick } from './faceRegions';
import { DEFAULT_OPACITY, TRY_ON_LABELS, type TryOnConfig } from './tryOnTypes';

const { Text } = Typography;
const { Dragger } = Upload;

const MODAL_CHROME_HEIGHT = 120;

type InputMode = 'upload' | 'camera';

type TryOnModalProps = {
  open: boolean;
  config: TryOnConfig;
  productName: string;
  onClose: () => void;
};

type ProcessedImage = {
  src: string;
  imgEl: HTMLImageElement;
  landmarks: FaceLandmarks;
};

export function TryOnModal({ open, config, productName, onClose }: TryOnModalProps) {
  const [activeColor, setActiveColor] = useState(config.color);
  const [opacity, setOpacity] = useState(DEFAULT_OPACITY[config.type]);
  const [mode, setMode] = useState<InputMode>('upload');
  const [processed, setProcessed] = useState<ProcessedImage | null>(null);
  const [capturing, setCapturing] = useState(false);
  const [inputError, setInputError] = useState<string | null>(null);

  const canvasRef = useRef<HTMLCanvasElement>(null);
  const { isLoading: detecting, error: detectError, detect } = useImageFaceDetection();
  const { videoRef, isActive: camActive, isLoading: camLoading, error: camError, start: startCam, stop: stopCam } = useCameraStream();

  // ─── drawing ────────────────────────────────────────────────────────────────

  const drawOnCanvas = useCallback(
    (canvas: HTMLCanvasElement, img: HTMLImageElement, landmarks: FaceLandmarks, color: string, op: number) => {
      canvas.width = img.naturalWidth;
      canvas.height = img.naturalHeight;
      const ctx = canvas.getContext('2d', { willReadFrequently: false });
      if (!ctx) return;
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = 'high';
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      ctx.drawImage(img, 0, 0);
      const w = canvas.width;
      const h = canvas.height;
      switch (config.type) {
        case 'lipstick':  drawLipstick(ctx, landmarks, color, op, w, h);  break;
        case 'eyeshadow': drawEyeshadow(ctx, landmarks, color, op, w, h); break;
        case 'blush':     drawBlush(ctx, landmarks, color, op, w, h);     break;
      }
    },
    [config.type],
  );

  // Re-draw whenever processed image appears or controls change
  useEffect(() => {
    if (!processed || !canvasRef.current) return;
    drawOnCanvas(canvasRef.current, processed.imgEl, processed.landmarks, activeColor, opacity);
  }, [processed, activeColor, opacity, drawOnCanvas]);

  // ─── mode switching ──────────────────────────────────────────────────────────

  const handleModeChange = useCallback((val: string | number) => {
    const next = val as InputMode;
    setMode(next);
    setInputError(null);
    if (next !== 'camera') stopCam();
  }, [stopCam]);

  // Camera cleanup on unmount (destroyOnHidden remounts fresh each open)
  useEffect(() => stopCam, [stopCam]);

  // ─── upload ──────────────────────────────────────────────────────────────────

  const processImg = useCallback(async (img: HTMLImageElement, objectUrl: string | null) => {
    setInputError(null);
    const landmarks = await detect(img);
    if (!landmarks) {
      setInputError('Không phát hiện được khuôn mặt. Hãy thử ảnh chụp mặt chính diện, đủ sáng.');
      if (objectUrl) URL.revokeObjectURL(objectUrl);
      return;
    }
    setProcessed({ src: objectUrl ?? img.src, imgEl: img, landmarks });
  }, [detect]);

  const handleFile = useCallback(async (file: File) => {
    setInputError(null);
    setProcessed(null);
    const url = URL.createObjectURL(file);
    const img = new Image();
    const loadErr = await new Promise<string | null>((resolve) => {
      img.onload = () => resolve(null);
      img.onerror = () => resolve('Không đọc được ảnh');
      img.src = url;
    });
    if (loadErr) { setInputError(loadErr); URL.revokeObjectURL(url); return; }
    await processImg(img, url);
  }, [processImg]);

  // ─── camera capture ───────────────────────────────────────────────────────────

  const handleCapture = useCallback(async () => {
    const video = videoRef.current;
    if (!video || !camActive) return;
    setCapturing(true);
    setInputError(null);
    setProcessed(null);

    // Snapshot video frame onto offscreen canvas, export as HTMLImageElement
    const snap = document.createElement('canvas');
    snap.width = video.videoWidth;
    snap.height = video.videoHeight;
    const snapCtx = snap.getContext('2d');
    if (!snapCtx) { setCapturing(false); return; }
    // Mirror horizontally to match selfie preview
    snapCtx.scale(-1, 1);
    snapCtx.drawImage(video, -snap.width, 0);

    snap.toBlob(async (blob) => {
      if (!blob) { setCapturing(false); return; }
      const url = URL.createObjectURL(blob);
      const img = new Image();
      img.onload = async () => {
        await processImg(img, url);
        setCapturing(false);
      };
      img.onerror = () => { setInputError('Không đọc được frame camera.'); setCapturing(false); };
      img.src = url;
    }, 'image/jpeg', 0.95);
  }, [videoRef, camActive, processImg]);

  // ─── download ────────────────────────────────────────────────────────────────

  const handleDownload = useCallback(() => {
    canvasRef.current?.toBlob((blob) => {
      if (!blob) return;
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `try-on-${Date.now()}.png`;
      a.click();
      URL.revokeObjectURL(url);
    }, 'image/png');
  }, []);

  // ─── derived ─────────────────────────────────────────────────────────────────

  const error = inputError ?? detectError ?? camError;
  const typeLabel = TRY_ON_LABELS[config.type];
  const swatches = config.swatches ?? [config.color];
  const hasSwatches = swatches.length > 1;
  const isProcessing = detecting || capturing;

  return (
    <Modal
      centered
      destroyOnHidden
      footer={null}
      onCancel={onClose}
      open={open}
      title={`Thử ${typeLabel} - ${productName}`}
      width="min(960px, 96vw)"
      styles={{
        body: { padding: 0, overflow: 'hidden' },
        header: { padding: '12px 20px', marginBottom: 0, borderBottom: '1px solid #f0f0f0' },
      }}
    >
      <div style={{ display: 'flex', height: `calc(100vh - ${MODAL_CHROME_HEIGHT}px)`, maxHeight: 720 }}>

        {/* ── Left: viewport ── */}
        <div style={{ flex: 1, minWidth: 0, position: 'relative', background: '#141414', overflow: 'hidden', display: 'flex', flexDirection: 'column' }}>

          {/* Tab switcher -- only shown before result */}
          {!processed && (
            <div style={{ padding: '12px 16px 0', background: '#1a1a1a' }}>
              <Segmented
                block
                onChange={handleModeChange}
                options={[
                  { label: <Flex gap={6} align="center" justify="center"><InboxOutlined />Tải ảnh lên</Flex>, value: 'upload' },
                  { label: <Flex gap={6} align="center" justify="center"><CameraOutlined />Camera</Flex>,     value: 'camera' },
                ]}
                value={mode}
                style={{ background: '#2a2a2a' }}
              />
            </div>
          )}

          {/* ── Upload mode ── */}
          {!processed && mode === 'upload' && (
            <div style={{ flex: 1, overflow: 'hidden' }}>
              <Dragger
                accept="image/jpeg,image/png,image/webp"
                beforeUpload={(file) => { void handleFile(file); return false; }}
                multiple={false}
                showUploadList={false}
                style={{ height: '100%', border: 'none', borderRadius: 0, background: 'transparent' }}
              >
                <Flex align="center" justify="center" vertical gap={10} style={{ height: '100%', padding: 32 }}>
                  {isProcessing ? (
                    <>
                      <Spin size="large" />
                      <Text style={{ color: '#aaa' }}>Đang nhận diện khuôn mặt...</Text>
                    </>
                  ) : (
                    <>
                      <InboxOutlined style={{ fontSize: 48, color: '#1677ff' }} />
                      <Text strong style={{ color: '#ddd', fontSize: 15 }}>Kéo thả hoặc bấm để chọn ảnh</Text>
                      <Text style={{ color: '#888', fontSize: 12, textAlign: 'center' }}>
                        Ảnh chụp mặt chính diện, đủ sáng (JPG · PNG · WEBP)
                      </Text>
                    </>
                  )}
                </Flex>
              </Dragger>
            </div>
          )}

          {/* ── Camera mode ── */}
          {!processed && mode === 'camera' && (
            <div style={{ flex: 1, position: 'relative', overflow: 'hidden', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center' }}>
              <video
                ref={videoRef}
                autoPlay
                muted
                playsInline
                style={{
                  width: '100%',
                  height: '100%',
                  objectFit: 'cover',
                  transform: 'scaleX(-1)',
                  display: camActive ? 'block' : 'none',
                }}
              />

              {!camActive && !camLoading && !camError && (
                <Flex vertical gap={12} align="center">
                  <CameraOutlined style={{ fontSize: 48, color: '#555' }} />
                  <Text style={{ color: '#888' }}>Camera chưa bật</Text>
                  <Button onClick={() => void startCam()} type="primary">Bật camera</Button>
                </Flex>
              )}

              {camLoading && (
                <Flex vertical gap={12} align="center">
                  <Spin size="large" />
                  <Text style={{ color: '#aaa' }}>Đang khởi động camera...</Text>
                </Flex>
              )}

              {/* Capture button overlay */}
              {camActive && (
                <div style={{ position: 'absolute', bottom: 20, left: 0, right: 0, display: 'flex', justifyContent: 'center' }}>
                  <Button
                    icon={<CameraOutlined />}
                    loading={isProcessing}
                    onClick={() => void handleCapture()}
                    shape="round"
                    size="large"
                    style={{ background: 'rgba(255,255,255,0.9)', border: 'none', fontWeight: 600, padding: '0 28px' }}
                  >
                    {isProcessing ? 'Đang xử lý...' : 'Chụp & Thử'}
                  </Button>
                </div>
              )}
            </div>
          )}

          {/* ── Result canvas ── */}
          {processed && (
            <>
              <canvas
                ref={canvasRef}
                style={{ position: 'absolute', inset: 0, width: '100%', height: '100%' }}
              />
              {/* Invisible img keeps correct aspect ratio for objectFit-like behaviour */}
              <img
                alt=""
                src={processed.src}
                style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', objectFit: 'contain', opacity: 0, pointerEvents: 'none' }}
              />
              <Button
                size="small"
                onClick={() => { if (processed.src.startsWith('blob:')) URL.revokeObjectURL(processed.src); setProcessed(null); setInputError(null); }}
                style={{ position: 'absolute', top: 10, left: 10, opacity: 0.9, zIndex: 2 }}
              >
                Thử lại
              </Button>
            </>
          )}

          {error && (
            <div style={{ position: 'absolute', bottom: 0, left: 0, right: 0, padding: 12, zIndex: 3 }}>
              <Alert description={error} showIcon type="error" />
            </div>
          )}
        </div>

        {/* ── Right: controls ── */}
        <div
          style={{
            width: 220,
            flexShrink: 0,
            display: 'flex',
            flexDirection: 'column',
            justifyContent: 'space-between',
            padding: '20px 16px',
            borderLeft: '1px solid #f0f0f0',
            background: '#fafafa',
          }}
        >
          <Flex vertical gap={20}>
            {hasSwatches && (
              <div>
                <Text style={{ fontSize: 12, color: '#888', display: 'block', marginBottom: 8 }}>MÀU SẮC</Text>
                <Flex gap={8} wrap="wrap">
                  {swatches.map((swatch) => (
                    <Tooltip key={swatch} title={swatch}>
                      <button
                        aria-label={`Chọn màu ${swatch}`}
                        onClick={() => setActiveColor(swatch)}
                        style={{
                          width: 30,
                          height: 30,
                          borderRadius: '50%',
                          background: swatch,
                          border: activeColor === swatch ? '2px solid #1677ff' : '2px solid #e0e0e0',
                          outline: activeColor === swatch ? '2px solid #91caff' : 'none',
                          cursor: 'pointer',
                          padding: 0,
                          boxShadow: '0 1px 3px rgba(0,0,0,0.2)',
                        }}
                      />
                    </Tooltip>
                  ))}
                </Flex>
              </div>
            )}

            <div>
              <Flex justify="space-between" style={{ marginBottom: 8 }}>
                <Text style={{ fontSize: 12, color: '#888' }}>ĐỘ ĐẬM</Text>
                <Text style={{ fontSize: 12, color: '#555' }}>{Math.round(opacity * 100)}%</Text>
              </Flex>
              <Slider
                max={1}
                min={0.05}
                onChange={(op) => setOpacity(op)}
                step={0.05}
                tooltip={{ open: false }}
                value={opacity}
              />
            </div>
          </Flex>

          <Flex vertical gap={8}>
            <Button block disabled={!processed} icon={<DownloadOutlined />} onClick={handleDownload} type="primary">
              Tải ảnh về
            </Button>
            <Button block onClick={onClose}>Đóng</Button>
          </Flex>
        </div>
      </div>
    </Modal>
  );
}
