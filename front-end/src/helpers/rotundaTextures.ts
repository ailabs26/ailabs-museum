import type { GalleryTheme } from './galleryTheme';

/** Hoạ tiết kiến trúc vẽ bằng Canvas 2D: không tải thêm ảnh, không mô phỏng hiện vật có thật. */
function canvasOf(width: number, height: number) {
  const canvas = document.createElement('canvas'); canvas.width = width; canvas.height = height;
  return { canvas, context: canvas.getContext('2d') };
}

const TAU = Math.PI * 2;

/** Small deterministic variations in the cast finish and star field, without animation. */
function flecks(ctx: CanvasRenderingContext2D, count: number, stars = false) {
  let seed = 83;
  const random = () => (seed = Math.imul(1664525, seed) + 1013904223 >>> 0) / 4294967296;
  for (let i = 0; i < count; i++) {
    ctx.fillStyle = random() > .5 || stars ? '#ffffff' : '#000000';
    ctx.globalAlpha = random() * (stars ? .9 : .08);
    const size = stars ? 1 + random() ** 6 * 3 : 2;
    ctx.fillRect(random() * ctx.canvas.width, random() * ctx.canvas.height, size, size);
  }
  ctx.globalAlpha = 1;
}

function circle(ctx: CanvasRenderingContext2D, x: number, y: number, radius: number) {
  ctx.beginPath(); ctx.arc(x, y, radius, 0, TAU); ctx.stroke();
}

export function drawSkylight(theme: GalleryTheme) {
  const { canvas, context: ctx } = canvasOf(1024, 1024);
  if (!ctx) return canvas;
  const sky = ctx.createRadialGradient(512, 512, 30, 512, 512, 512);
  sky.addColorStop(0, '#fffef7'); sky.addColorStop(.55, '#c2dcf5');
  sky.addColorStop(.86, theme.light); sky.addColorStop(1, theme.metal);
  ctx.fillStyle = sky; ctx.fillRect(0, 0, 1024, 1024);
  flecks(ctx, 24000);
  ctx.strokeStyle = theme.panel;
  for (let i = 0; i < 36; i++) {
    const a = i * TAU / 36;
    ctx.lineWidth = i % 3 ? 3 : 9;
    ctx.beginPath(); ctx.moveTo(512 + Math.cos(a) * 106, 512 + Math.sin(a) * 106);
    ctx.lineTo(512 + Math.cos(a) * 512, 512 + Math.sin(a) * 512); ctx.stroke();
  }
  for (const r of [107, 118, 307, 488, 500]) circle(ctx, 512, 512, r);
  return canvas;
}

/** Light falls off inside each recessed wall bay. The centre panel carries localised type. */
function panel(ctx: CanvasRenderingContext2D, theme: GalleryTheme, background: string) {
  const { width, height } = ctx.canvas;
  ctx.fillStyle = background; ctx.fillRect(0, 0, width, height);
  const light = ctx.createRadialGradient(width / 2, 80, 0, width / 2, 200, height);
  light.addColorStop(0, theme.accent + '66'); light.addColorStop(.4, theme.accent + '12');
  light.addColorStop(1, '#100c0a66');
  ctx.fillStyle = light; ctx.fillRect(0, 0, width, height);
  const edges = ctx.createLinearGradient(0, 0, width, 0);
  edges.addColorStop(0, '#000a'); edges.addColorStop(.12, '#0000');
  edges.addColorStop(.88, '#0000'); edges.addColorStop(1, '#000a');
  ctx.fillStyle = edges; ctx.fillRect(0, 0, width, height);
  flecks(ctx, 45000);
}

function lotus(ctx: CanvasRenderingContext2D) {
  ctx.translate(256, 690);
  lotusPetals(ctx);
}

export function lotusPetals(ctx: CanvasRenderingContext2D) {
  for (let i = -3; i <= 3; i++) {
    ctx.save(); ctx.rotate(i * .39);
    const h = 360 - Math.abs(i) * 49;
    ctx.beginPath(); ctx.moveTo(0, 0);
    ctx.bezierCurveTo(-55, -h * .5, -82, -h * .65, 0, -h);
    ctx.bezierCurveTo(82, -h * .65, 55, -h * .5, 0, 0);
    ctx.fillStyle = '#d4b37b30'; ctx.fill(); ctx.stroke();
    ctx.restore();
  }
  for (let i = 0; i < 5; i++) {
    ctx.beginPath(); ctx.ellipse(0, 18 + i * 18, 90 + i * 25, 12, 0, 0, TAU); ctx.stroke();
  }
}

function aerospace(ctx: CanvasRenderingContext2D, orbit: boolean) {
  if (orbit) {
    flecks(ctx, 480, true);
    ctx.shadowColor = '#61cfff'; ctx.shadowBlur = 22;
    for (let i = 0; i < 3; i++) {
      ctx.beginPath(); ctx.ellipse(256, 510, 225, 82, -.55 + i * 1.08, 0, TAU); ctx.stroke();
    }
    circle(ctx, 256, 510, 44);
    ctx.lineWidth = 7; circle(ctx, 420, 1560, 762);
  } else {
    for (const sign of [-1, 1]) for (let i = 0; i < 6; i++) {
      const y = 490 + i * 24;
      ctx.beginPath(); ctx.moveTo(256 + sign * 58, y);
      ctx.lineTo(256 + sign * (218 - i * 21), y - 84 + i * 10);
      ctx.lineTo(256 + sign * (193 - i * 21), y - 54 + i * 9);
      ctx.closePath(); ctx.stroke();
    }
    circle(ctx, 256, 550, 50); circle(ctx, 256, 550, 39);
    for (let i = 0; i < 8; i++) circle(ctx, 256, 1650, 850 + i * 10);
  }
}

export function drawFrieze(theme: GalleryTheme) {
  const { canvas, context: ctx } = canvasOf(512, 1024);
  if (!ctx) return canvas;
  panel(ctx, theme, theme.motif === 'imperial' ? '#86503b' : theme.panel);
  ctx.strokeStyle = theme.motif === 'lotus' ? '#debd86' : theme.accent;
  ctx.lineWidth = 2; ctx.shadowColor = '#0009'; ctx.shadowOffsetY = 3;
  ctx.save();
  switch (theme.motif) {
    case 'lotus': lotus(ctx); break;
    case 'orbit': case 'wing': aerospace(ctx, theme.motif === 'orbit'); break;
    case 'relief': case 'imperial': {
      const imperial = theme.motif === 'imperial';
      ctx.translate(256, 532);
      for (const r of [59, 68, 105, 148, 155, 188, 196]) circle(ctx, 0, 0, r);
      for (let i = 0; i < 48; i++) {
        ctx.rotate(TAU / 48); ctx.lineWidth = i % 2 ? 1 : 4;
        ctx.strokeRect(-4, 160, 8, 20);
        ctx.beginPath(); ctx.moveTo(-7, 107); ctx.lineTo(0, 145); ctx.lineTo(7, 107); ctx.stroke();
        if (!imperial) {
          ctx.fillStyle = i % 2 ? '#c69a5026' : '#04040426';
          ctx.fillRect(-6, 206, 12, 400);
        }
      }
      if (imperial) for (const y of [-375, -297, 255, 333]) for (let x = -216; x < 210; x += 54) {
        ctx.strokeRect(x, y, 44, 44); ctx.strokeRect(x + 9, y + 9, 26, 26);
      }
      break;
    }
    case 'aura':
      for (let i = 0; i < 14; i++) circle(ctx, 256, 530 + i * 9, 49 + i * 11);
  }
  ctx.restore();
  return canvas;
}

export function drawRotundaSign(theme: GalleryTheme, roomName?: string) {
  const { canvas, context: ctx } = canvasOf(1024, 896);
  if (!ctx) return canvas;
  panel(ctx, theme, theme.motif === 'lotus' ? theme.wall : theme.panel);
  ctx.textAlign = 'center'; ctx.fillStyle = theme.ink;
  ctx.shadowColor = '#0006'; ctx.shadowBlur = 4; ctx.shadowOffsetY = 4;
  ctx.font = '106px Georgia, serif'; ctx.fillText('A U R A', 512, 172);
  ctx.font = '36px Georgia, serif'; ctx.fillText('M U S E U M', 512, 229);
  ctx.fillRect(296, 216, 72, 2); ctx.fillRect(656, 216, 72, 2);
  const name = roomName?.trim() ?? '';
  ctx.font = '42px "Times New Roman", serif';
  const middle = name.lastIndexOf(' ', Math.ceil(name.length / 2));
  const lines = ctx.measureText(name).width > 890 && middle > 0 ? [name.slice(0, middle), name.slice(middle + 1)] : [name];
  lines.forEach((line, i) => ctx.fillText(line, 512, 312 + i * 52, 900));
  ctx.strokeStyle = theme.ink;
  ctx.lineWidth = 2; ctx.globalAlpha = .5;
  ctx.strokeRect(28, 28, 968, 840);
  ctx.translate(512, 685);
  for (let i = 0; i < 48; i++) {
    ctx.rotate(TAU / 48);
    ctx.beginPath(); ctx.moveTo(0, 55); ctx.lineTo(0, i % 4 ? 114 : 158); ctx.stroke();
  }
  for (const r of [44, 48, 123, 130]) circle(ctx, 0, 0, r);
  return canvas;
}
