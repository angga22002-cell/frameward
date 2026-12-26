import type { VethinkAnimPart, VethinkAnimScene, VethinkAnimShape } from './contentLab';

const pathCache = new WeakMap<VethinkAnimShape, Path2D | null>();

function clamp(v: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, v));
}

function safeNum(v: unknown, fallback: number): number {
  const n = Number(v);
  return Number.isFinite(n) ? n : fallback;
}

function getOrBuildPath(shape: VethinkAnimShape): Path2D | null {
  if (pathCache.has(shape)) {
    return pathCache.get(shape) ?? null;
  }
  let p: Path2D | null = null;
  try {
    if (Array.isArray(shape.c) && shape.c.length >= 4) {
      const [cx, cy, rx, ry] = shape.c.map(Number);
      if (
        Number.isFinite(cx) &&
        Number.isFinite(cy) &&
        Number.isFinite(rx) &&
        Number.isFinite(ry)
      ) {
        p = new Path2D();
        p.ellipse(cx, cy, Math.abs(rx), Math.abs(ry), 0, 0, Math.PI * 2);
      }
    } else if (typeof shape.d === 'string' && shape.d.trim().length > 0) {
      p = new Path2D(shape.d.trim());
    }
  } catch {
    p = null;
  }
  pathCache.set(shape, p);
  return p;
}

function easeOutBack(x: number): number {
  const t = clamp(x, 0, 1);
  if (t <= 0) return 0;
  if (t >= 1) return 1;
  return 1 + 2.7 * Math.pow(t - 1, 3) + 1.7 * Math.pow(t - 1, 2);
}

function drawShape(ctx: CanvasRenderingContext2D, shape: VethinkAnimShape) {
  const path = getOrBuildPath(shape);
  if (!path) return;
  try {
    if (shape.fill) {
      ctx.fillStyle = shape.fill;
      ctx.fill(path);
    }
    if (shape.stroke) {
      ctx.strokeStyle = shape.stroke;
      ctx.lineWidth = clamp(safeNum(shape.w, 3), 0.5, 24);
      ctx.stroke(path);
    }
  } catch {
    // Skip malformed individual shape without interrupting frame rendering
  }
}

function drawPart(
  ctx: CanvasRenderingContext2D,
  part: VethinkAnimPart,
  index: number,
  time: number,
  staticThumbnail: boolean
) {
  const pivotX = Array.isArray(part.pivot) ? safeNum(part.pivot[0], 180) : 180;
  const pivotY = Array.isArray(part.pivot) ? safeNum(part.pivot[1], 300) : 300;

  let dx = 0;
  let dy = 0;
  let rotation = 0;
  let sx = 1;
  let sy = 1;
  let alpha = 1;
  let scaleEntrance = 1;

  if (!staticThumbnail) {
    const entranceProgress = clamp((time - index * 0.1) / 0.48, 0, 1);
    if (entranceProgress <= 0) return;
    scaleEntrance = Math.max(0.01, easeOutBack(entranceProgress));

    const amp = clamp(safeNum(part.amp, 1), 0, 4);
    const speed = clamp(safeNum(part.speed, 1), 0, 6);
    const delay = clamp(safeNum(part.delay, 0), -10, 10);
    const s = time * speed + delay;

    switch (part.anim) {
      case 'float':
        dy = Math.sin(s * 2) * 8 * amp;
        break;
      case 'bounce': {
        const b = Math.abs(Math.sin(s * 3));
        dy = -b * 30 * amp;
        sy = 1 - Math.pow(1 - b, 8) * 0.12;
        sx = 2 - sy;
        break;
      }
      case 'sway':
        rotation = Math.sin(s * 3) * 0.18 * amp;
        break;
      case 'spin':
        rotation = s * 2;
        break;
      case 'pulse':
        sx = sy = 1 + Math.sin(s * 4) * 0.06 * amp;
        break;
      case 'blink':
        if (((s % 3) + 3) % 3 > 2.85) sy = 0.1;
        break;
      case 'drift':
        dx = Math.sin(s * 0.8) * 30 * amp;
        break;
      case 'rise': {
        const riseOffset = (((s * 40) % 90) + 90) % 90;
        dy = -riseOffset * amp;
        alpha = clamp(1 - riseOffset / 100, 0, 1);
        break;
      }
      case 'shake':
        dx = Math.sin(s * 40) * 3 * amp;
        break;
      default:
        break;
    }
  }

  ctx.save();
  ctx.globalAlpha *= alpha;
  ctx.translate(pivotX + dx, pivotY + dy);
  ctx.rotate(rotation);
  ctx.scale(sx * scaleEntrance, sy * scaleEntrance);
  ctx.translate(-pivotX, -pivotY);

  if (Array.isArray(part.shapes)) {
    for (const shape of part.shapes) {
      drawShape(ctx, shape);
    }
  }
  ctx.restore();
}

export interface DrawVethinkAnimOptions {
  time: number;
  duration: number;
  showAtmosphere?: boolean;
  staticThumbnail?: boolean;
  transparentBg?: boolean;
  /** Optional scale modifier for compositing cleanly inside the 360x640 safe zone */
  objectScale?: number;
  /** Optional vertical offset in logical 360x640 coordinates */
  offsetY?: number;
}

/**
 * Draws a Studio Animasi Vethink JSON vector scene into the current 360x640 logical canvas space.
 * Uses pure Canvas2D Path2D rendering — zero raw HTML/SVG DOM injection.
 */
export function drawVethinkAnimScene(
  ctx: CanvasRenderingContext2D,
  scene: VethinkAnimScene,
  options: DrawVethinkAnimOptions
) {
  const time = Math.max(0, options.time);
  const duration = Math.max(0.1, options.duration);
  const showAtmosphere = options.showAtmosphere ?? !options.transparentBg;
  const staticThumbnail = options.staticThumbnail ?? false;
  const transparentBg = options.transparentBg ?? false;
  const objectScale = options.objectScale ?? 1;
  const offsetY = options.offsetY ?? 0;

  ctx.save();

  if (!transparentBg) {
    const grad = ctx.createLinearGradient(0, 0, 0, 640);
    const c0 = scene.bg?.[0] || '#e9e1ff';
    const c1 = scene.bg?.[1] || '#b9a6ff';
    try {
      grad.addColorStop(0, c0);
      grad.addColorStop(1, c1);
    } catch {
      grad.addColorStop(0, '#e9e1ff');
      grad.addColorStop(1, '#b9a6ff');
    }
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 360, 640);

    if (showAtmosphere) {
      ctx.fillStyle = 'rgba(255, 255, 255, 0.18)';
      [40, 150, 260].forEach((x, idx) => {
        const shift = Math.sin(time * 0.5 + idx) * 20;
        ctx.beginPath();
        ctx.moveTo(x + shift, 0);
        ctx.lineTo(x + 40 + shift, 0);
        ctx.lineTo(x + 90, 470);
        ctx.lineTo(x, 470);
        ctx.closePath();
        ctx.fill();
      });

      for (let i = 0; i < 18; i += 1) {
        const px = (i * 83 + time * 6) % 360;
        const py = 640 - ((i * 137 + time * (12 + (i % 5) * 4)) % 640);
        ctx.beginPath();
        ctx.arc(px, py, 1.5 + (i % 3), 0, Math.PI * 2);
        ctx.fillStyle = 'rgba(255, 255, 255, 0.6)';
        ctx.fill();
      }
    }
  }

  ctx.save();
  const zoom = staticThumbnail ? 1 : 1 + clamp(time / duration, 0, 1) * 0.08;
  ctx.translate(180, 290 + offsetY);
  ctx.scale(zoom * objectScale, zoom * objectScale);
  ctx.translate(-180, -300);

  if (!transparentBg) {
    ctx.fillStyle = 'rgba(0, 0, 0, 0.11)';
    ctx.beginPath();
    ctx.ellipse(180, 440, 105, 14, 0, 0, Math.PI * 2);
    ctx.fill();
  } else {
    // Soft radial backdrop halo so pastel vector artwork pops crisply over dark or busy Pexels video
    const halo = ctx.createRadialGradient(180, 300, 18, 180, 300, 156);
    halo.addColorStop(0, 'rgba(255, 255, 255, 0.34)');
    halo.addColorStop(0.55, 'rgba(247, 245, 238, 0.14)');
    halo.addColorStop(1, 'rgba(247, 245, 238, 0)');
    ctx.fillStyle = halo;
    ctx.beginPath();
    ctx.arc(180, 300, 156, 0, Math.PI * 2);
    ctx.fill();

    ctx.shadowColor = 'rgba(10, 18, 30, 0.38)';
    ctx.shadowBlur = 16;
    ctx.shadowOffsetY = 6;
  }

  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  const parts = Array.isArray(scene.parts) ? scene.parts : [];
  for (let i = 0; i < parts.length; i += 1) {
    drawPart(ctx, parts[i], i, time, staticThumbnail);
  }
  ctx.restore();

  ctx.restore();
}
