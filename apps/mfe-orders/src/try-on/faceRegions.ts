import type { FaceLandmarks } from './useFaceDetection';

// MediaPipe FaceMesh 468-point landmark indices
// Reference: https://github.com/google/mediapipe/blob/master/mediapipe/modules/face_geometry/data/canonical_face_model_uv_visualization.png

export const LIP_OUTER_INDICES = [
  61, 146, 91, 181, 84, 17, 314, 405, 321, 375, 291,
  185, 40, 39, 37, 0, 267, 269, 270, 409,
];

export const LIP_INNER_INDICES = [
  78, 95, 88, 178, 87, 14, 317, 402, 318, 324, 308,
  191, 80, 81, 82, 13, 312, 311, 310, 415,
];

export const LEFT_EYE_SHADOW_INDICES = [
  226, 247, 30, 29, 27, 28, 56, 190,
  243, 112, 26, 22, 23, 24, 110, 25,
];

export const RIGHT_EYE_SHADOW_INDICES = [
  463, 414, 286, 258, 257, 259, 260, 467,
  446, 255, 339, 254, 253, 252, 256, 341,
];

export const LEFT_CHEEK_INDICES = [50, 101, 118, 117, 111, 36, 205, 206, 207, 187, 123, 116, 143, 35];
export const RIGHT_CHEEK_INDICES = [280, 352, 347, 346, 340, 266, 425, 426, 427, 411, 352, 345, 372, 265];

type Point2D = { x: number; y: number };

export function landmarksToCanvas(
  landmarks: FaceLandmarks,
  indices: number[],
  canvasWidth: number,
  canvasHeight: number,
): Point2D[] {
  return indices.map((i) => ({
    x: landmarks[i].x * canvasWidth,
    y: landmarks[i].y * canvasHeight,
  }));
}

// Draw a smooth closed path using Catmull-Rom spline converted to bezier segments.
// This eliminates the jagged edges from straight lineTo segments.
function drawSmoothPath(ctx: CanvasRenderingContext2D, points: Point2D[], tension = 0.4): void {
  if (points.length < 3) return;

  const n = points.length;
  ctx.beginPath();
  ctx.moveTo(points[0].x, points[0].y);

  for (let i = 0; i < n; i++) {
    const p0 = points[(i - 1 + n) % n];
    const p1 = points[i];
    const p2 = points[(i + 1) % n];
    const p3 = points[(i + 2) % n];

    const cp1x = p1.x + (p2.x - p0.x) * tension;
    const cp1y = p1.y + (p2.y - p0.y) * tension;
    const cp2x = p2.x - (p3.x - p1.x) * tension;
    const cp2y = p2.y - (p3.y - p1.y) * tension;

    ctx.bezierCurveTo(cp1x, cp1y, cp2x, cp2y, p2.x, p2.y);
  }

  ctx.closePath();
}

// Feathered region: fill shape then apply a soft erode mask at the border.
function drawFeatheredRegion(
  ctx: CanvasRenderingContext2D,
  points: Point2D[],
  color: string,
  opacity: number,
  featherPx: number,
): void {
  if (points.length < 3) return;

  ctx.save();
  ctx.globalCompositeOperation = 'source-over';

  // Step 1: draw fill on an offscreen canvas so we can apply feather via shadow
  const cx = points.reduce((s, p) => s + p.x, 0) / points.length;
  const cy = points.reduce((s, p) => s + p.y, 0) / points.length;
  const maxR = Math.max(...points.map((p) => Math.hypot(p.x - cx, p.y - cy)));
  const pad = featherPx * 2;
  const bx = Math.max(0, Math.round(cx - maxR - pad));
  const by = Math.max(0, Math.round(cy - maxR - pad));
  const bw = Math.round((maxR + pad) * 2);
  const bh = Math.round((maxR + pad) * 2);

  const off = document.createElement('canvas');
  off.width = bw;
  off.height = bh;
  const offCtx = off.getContext('2d')!;

  // Translate points to offscreen canvas coords
  const localPts = points.map((p) => ({ x: p.x - bx, y: p.y - by }));

  // Use shadow blur as feather -- draw white shape, use as mask
  offCtx.save();
  offCtx.shadowColor = color;
  offCtx.shadowBlur = featherPx;
  offCtx.fillStyle = color;
  drawSmoothPath(offCtx, localPts);
  offCtx.fill();
  offCtx.restore();

  // Step 2: composite onto main canvas with multiply
  ctx.globalAlpha = opacity;
  ctx.globalCompositeOperation = 'multiply';
  ctx.drawImage(off, bx, by);
  ctx.restore();
}

export function drawLipstick(
  ctx: CanvasRenderingContext2D,
  landmarks: FaceLandmarks,
  color: string,
  opacity: number,
  w: number,
  h: number,
): void {
  const outer = landmarksToCanvas(landmarks, LIP_OUTER_INDICES, w, h);
  const inner = landmarksToCanvas(landmarks, LIP_INNER_INDICES, w, h);

  // Step 1: clip to lip shape so color stays inside lips precisely
  ctx.save();
  ctx.beginPath();
  drawSmoothPath(ctx, outer);
  // Subtract mouth opening via evenodd
  drawSmoothPath(ctx, inner);
  ctx.clip('evenodd');

  // Step 2: flood fill with color using multiply for natural skin interaction
  ctx.globalAlpha = opacity;
  ctx.globalCompositeOperation = 'multiply';
  ctx.fillStyle = color;
  ctx.fillRect(0, 0, w, h);

  // Step 3: add gloss highlight -- thin semi-transparent white strip on upper lip
  const topLip = [outer[15], outer[14], outer[13], outer[12], outer[11]]; // top center points
  if (topLip.every(Boolean)) {
    const glossGrad = ctx.createLinearGradient(
      topLip[0].x, topLip[0].y,
      topLip[0].x, topLip[0].y + (h * 0.015),
    );
    glossGrad.addColorStop(0, `rgba(255,255,255,${opacity * 0.35})`);
    glossGrad.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.globalCompositeOperation = 'source-over';
    ctx.fillStyle = glossGrad;
    ctx.fillRect(0, 0, w, h);
  }

  ctx.restore();

  // Step 4: soft feather at lip border -- draw a slightly blurred outline to blend edge
  ctx.save();
  ctx.globalAlpha = opacity * 0.25;
  ctx.globalCompositeOperation = 'multiply';
  ctx.strokeStyle = color;
  ctx.lineWidth = Math.max(2, w * 0.002);
  ctx.filter = `blur(${Math.max(1, w * 0.003)}px)`;
  drawSmoothPath(ctx, outer);
  ctx.stroke();
  ctx.filter = 'none';
  ctx.restore();
}

export function drawEyeshadow(
  ctx: CanvasRenderingContext2D,
  landmarks: FaceLandmarks,
  color: string,
  opacity: number,
  w: number,
  h: number,
): void {
  const leftEye = landmarksToCanvas(landmarks, LEFT_EYE_SHADOW_INDICES, w, h);
  const rightEye = landmarksToCanvas(landmarks, RIGHT_EYE_SHADOW_INDICES, w, h);

  const feather = Math.max(6, w * 0.012);
  drawFeatheredRegion(ctx, leftEye, color, opacity, feather);
  drawFeatheredRegion(ctx, rightEye, color, opacity, feather);
}

export function drawBlush(
  ctx: CanvasRenderingContext2D,
  landmarks: FaceLandmarks,
  color: string,
  opacity: number,
  w: number,
  h: number,
): void {
  const left = landmarksToCanvas(landmarks, LEFT_CHEEK_INDICES, w, h);
  const right = landmarksToCanvas(landmarks, RIGHT_CHEEK_INDICES, w, h);

  const drawSoftBlush = (points: Point2D[]) => {
    if (!points.length) return;
    const cx = points.reduce((s, p) => s + p.x, 0) / points.length;
    const cy = points.reduce((s, p) => s + p.y, 0) / points.length;
    const radius = Math.max(...points.map((p) => Math.hypot(p.x - cx, p.y - cy))) * 1.3;

    // Multi-stop gradient: opaque core -> transparent edge for natural blush diffusion
    const gradient = ctx.createRadialGradient(cx, cy, 0, cx, cy, radius);
    gradient.addColorStop(0, color);
    gradient.addColorStop(0.4, color);
    gradient.addColorStop(1, 'rgba(0,0,0,0)');

    ctx.save();
    ctx.globalAlpha = opacity;
    ctx.globalCompositeOperation = 'multiply';
    ctx.fillStyle = gradient;
    // Use filter blur for an extra-soft edge instead of hard ellipse
    ctx.filter = `blur(${Math.round(radius * 0.15)}px)`;
    ctx.beginPath();
    ctx.ellipse(cx, cy, radius * 0.85, radius * 0.6, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.filter = 'none';
    ctx.restore();
  };

  drawSoftBlush(left);
  drawSoftBlush(right);
}
