import { bush, carSprite, curveSign, palm, ridge, type Sprite } from './art';
import { LAPS, MAX_SPEED, SEG, formatTime, position, rpm, trackOutline, type Race } from './sim';

const outlines = new WeakMap<number[], [number, number][]>();
let scenery: { far: Sprite; near: Sprite; palm: Sprite; bush: Sprite; left: Sprite; right: Sprite } | null = null;
let pan = 0, lastZ = 0;

const loadScenery = () => ({
  far: ridge('#7a5a9e', '#a784bd', 70, 3, 1), near: ridge('#2f6b5a', '#4d9273', 42, 5, 4),
  palm: palm(), bush: bush(), left: curveSign(-1), right: curveSign(1),
});

function background(g: CanvasRenderingContext2D, curve: number, z: number) {
  const art = (scenery ??= loadScenery());
  const sky = ['#2b4ca8', '#4a6fc4', '#7a8fd0', '#b79ac4', '#f0a98c', '#ffd08a'];
  sky.forEach((c, i) => { g.fillStyle = c; g.fillRect(0, (i * H) / 12, W, H / 12 + 1); });
  g.fillStyle = '#fff1b0'; g.beginPath(); g.arc(360, 100, 22, 0, 7); g.fill();
  const moved = z - lastZ;
  if (moved > 0 && moved < 2000) pan += curve * moved * 0.004;
  lastZ = z;
  for (const [img, speed] of [[art.far, 0.5], [art.near, 1]] as const) {
    const x = -((((pan * speed) % W) + W) % W);
    g.drawImage(img, x, H / 2 - img.height); g.drawImage(img, x + W, H / 2 - img.height);
  }
}

/** Desenha um sprite apoiado em (x, y) com a largura pedida. */
function stamp(g: CanvasRenderingContext2D, img: Sprite, x: number, y: number, w: number) {
  const h = (w * img.height) / img.width;
  g.drawImage(img, x - w / 2, y - h, w, h);
}

/** Riscos nas bordas acima de 200 km/h; ficam fora do centro da pista. */
function speedLines(g: CanvasRenderingContext2D, speed: number, z: number) {
  const strength = Math.min(1, ((speed / MAX_SPEED) * 280 - 200) / 80);
  if (strength <= 0) return;
  g.strokeStyle = `rgba(255,255,255,${0.35 * strength})`; g.lineWidth = 2; g.beginPath();
  for (let i = 0; i < 12; i++) {
    const side = i % 2 ? 1 : -1;
    const t = (z / 2500 + i * 0.17) % 1;
    const dx = side * (150 + t * 100), dy = ((i * 37) % 100) - 30;
    g.moveTo(W / 2 + dx, H / 2 + dy * (0.6 + t));
    g.lineTo(W / 2 + dx * 1.18, H / 2 + dy * (0.6 + t) * 1.18);
  }
  g.stroke();
}

/** Poeira saindo das rodas quando o carro está fora da pista. */
function dust(g: CanvasRenderingContext2D, z: number) {
  for (let i = 0; i < 14; i++) {
    const t = (z / 900 + i * 0.071) % 1;
    const side = i % 2 ? 1 : -1;
    const size = 4 + t * 10;
    g.fillStyle = `rgba(196,160,110,${0.8 * (1 - t)})`;
    g.fillRect(W / 2 + side * (44 + t * 40) - size / 2, H - 12 - t * 28 - ((i * 7) % 9), size, size);
  }
}

/** Painel inferior direito: arco de rotação, velocidade e marcha. */
function dashboard(g: CanvasRenderingContext2D, r: Race) {
  // com os botões sobrepostos, o painel sobe para não ficar sob os pedais
  const overlay = matchMedia('(orientation:landscape) and (pointer:coarse)').matches;
  const cx = W - 52, cy = overlay ? H - 128 : H - 48, level = rpm(r);
  g.fillStyle = '#10121ccc'; g.beginPath(); g.arc(cx, cy, 44, 0, 7); g.fill();
  g.lineWidth = 6;
  for (let i = 0; i < 18; i++) {
    const a = Math.PI * (0.8 + (i / 18) * 1.4);
    g.strokeStyle = i / 18 >= level ? '#3a3d4d' : i > 14 ? '#ff4136' : '#35d0ba';
    g.beginPath(); g.arc(cx, cy, 38, a, a + 0.18); g.stroke();
  }
  g.textAlign = 'center'; g.fillStyle = '#fff'; g.font = 'bold 20px monospace';
  g.fillText(String(Math.round((r.player.speed / MAX_SPEED) * 280)), cx, cy + 2);
  g.font = '9px monospace'; g.fillText('km/h', cx, cy + 12);
  g.fillStyle = '#ffcc00'; g.font = 'bold 11px monospace';
  g.fillText(`${r.manual ? 'MAN' : 'AUTO'} ${r.gear}`, cx, cy + 25);
}

function panel(g: CanvasRenderingContext2D, x: number, y: number, w: number, h: number) {
  g.fillStyle = '#10121ccc'; g.fillRect(x, y, w, h);
}

/** Cronômetro no alto, posição em destaque e voltas à direita. */
function hud(g: CanvasRenderingContext2D, r: Race) {
  panel(g, W / 2 - 62, 6, 124, 24);
  panel(g, W - 100, 6, 94, 62);
  g.textAlign = 'center'; g.fillStyle = '#fff'; g.font = 'bold 18px monospace';
  g.fillText(formatTime(r.player.finished ?? r.time), W / 2, 24);
  g.fillStyle = '#ffcc00'; g.font = 'bold 28px monospace';
  g.fillText(`${position(r)}º`, W - 53, 31);
  g.fillStyle = '#fff'; g.font = '10px monospace';
  g.fillText(`de ${r.rivals.length + 1}`, W - 53, 42);
  g.fillText(`VOLTA ${Math.min(LAPS, r.lapsDone + 1)}/${LAPS}`, W - 53, 53);
  g.fillText(`MELHOR ${r.bestLap === null ? '--' : formatTime(r.bestLap).slice(1)}`, W - 53, 64);
}

function minimap(g: CanvasRenderingContext2D, r: Race) {
  const outline = outlines.get(r.curves) ?? trackOutline(r.curves);
  outlines.set(r.curves, outline);
  const at = (z: number) => outline[Math.floor(z / SEG) % outline.length];
  const pos = ([x, y]: [number, number]): [number, number] => [14 + x * 70, 14 + y * 70];
  const ys = outline.map((p) => p[1]);
  panel(g, 6, 6, 86, Math.max(...ys) * 70 + 16);
  for (const [color, width] of [['#000', 6], ['#fff', 3]] as const) {
    g.strokeStyle = color; g.lineWidth = width; g.beginPath();
    outline.forEach((p) => g.lineTo(...pos(p)));
    g.closePath(); g.stroke();
  }
  const dot = (z: number, color: string, size: number) => {
    const [x, y] = pos(at(z)); g.fillStyle = color; g.fillRect(x - size / 2, y - size / 2, size, size);
  };
  for (const c of r.rivals) dot(c.z, '#222', 3);
  dot(r.player.z, '#ff2d2d', 6);
}

const W = 480, H = 270, DRAW = 120, DEPTH = 0.8, ROAD = 1000, CAM = 900;

function quad(g: CanvasRenderingContext2D, color: string, x1: number, y1: number, w1: number, x2: number, y2: number, w2: number) {
  g.fillStyle = color;
  g.beginPath();
  g.moveTo(x1 - w1, y1); g.lineTo(x2 - w2, y2); g.lineTo(x2 + w2, y2); g.lineTo(x1 + w1, y1);
  g.fill();
}

export function render(g: CanvasRenderingContext2D, r: Race): void {
  const p = r.player;
  background(g, r.curves[Math.floor(p.z / SEG) % r.curves.length], p.z);
  g.fillStyle = '#3d9b4a'; g.fillRect(0, H / 2, W, H / 2);
  const base = Math.floor(p.z / SEG), offset = (p.z % SEG) / SEG;
  const height = (i: number) => r.heights[i % r.heights.length];
  const camY = height(base) + (height(base + 1) - height(base)) * offset;
  const project = (n: number, shift: number) => {
    const scale = DEPTH / Math.max(1, n * SEG - offset * SEG + SEG);
    const rise = height(base + n) - camY;
    return { x: W / 2 + scale * (shift - p.x * ROAD) * W / 2, y: H / 2 + scale * (CAM - rise) * H / 2, w: scale * ROAD * W / 2 };
  };
  g.imageSmoothingEnabled = false;
  const segs: { near: ReturnType<typeof project>; far: ReturnType<typeof project>; i: number }[] = [];
  let shift = 0, dx = -r.curves[base % r.curves.length] * offset;
  for (let n = 0; n < DRAW; n++) {
    const near = project(n, shift);
    shift += dx; dx += r.curves[(base + n) % r.curves.length];
    segs.push({ near, far: project(n + 1, shift), i: base + n });
  }
  // linha mais alta já coberta pelo chão mais próximo: o que passa dela fica escondido atrás do morro
  const clip: number[] = [];
  let top = H;
  for (let n = 0; n < DRAW; n++) {
    clip.push(top);
    top = Math.min(top, segs[n].near.y);
  }
  for (let n = DRAW - 1; n >= 0; n--) {
    const { near: a, far: b, i } = segs[n];
    g.save();
    g.beginPath(); g.rect(0, 0, W, clip[n]); g.clip();
    const alt = Math.floor(i / 3) % 2 === 0;
    g.fillStyle = alt ? '#2b7a39' : '#47ad55'; g.fillRect(0, b.y, W, Math.max(0, a.y - b.y + 1));
    quad(g, alt ? '#f4f4f4' : '#d6342c', a.x, a.y, a.w * 1.15, b.x, b.y, b.w * 1.15);
    quad(g, alt ? '#444751' : '#5a5e69', a.x, a.y, a.w, b.x, b.y, b.w);
    if (i % r.curves.length < 2) {
      for (let k = 0; k < 10; k++) {
        const t = -0.9 + k * 0.2;
        quad(g, (k + i) % 2 ? '#111' : '#fff', a.x + a.w * t, a.y, a.w * 0.1, b.x + b.w * t, b.y, b.w * 0.1);
      }
    } else if (alt) {
      for (const lane of [-0.33, 0.33]) quad(g, '#e8e8e8', a.x + a.w * lane, a.y, a.w * 0.015, b.x + b.w * lane, b.y, b.w * 0.015);
    }
    if (n > 2) {
      const art = scenery!;
      const index = i % r.curves.length;
      const ahead = r.curves[(index + 15) % r.curves.length];
      if (Math.abs(ahead) > 1.2 && index % 4 === 0) {
        stamp(g, ahead < 0 ? art.left : art.right, a.x - Math.sign(ahead) * a.w * 1.35, a.y, a.w * 0.3);
      } else if (index % 11 === 0) {
        const side = index % 22 === 0 ? -1 : 1;
        stamp(g, art.palm, a.x + side * a.w * 1.8, a.y, a.w * 0.8);
      }
      if (index % 7 === 3) stamp(g, art.bush, a.x + (index % 2 ? -1 : 1) * a.w * 2.4, a.y, a.w * 0.5);
    }
    for (const c of r.rivals) {
      const ahead = Math.floor(c.z / SEG) - base;
      const lapped = ((ahead % r.curves.length) + r.curves.length) % r.curves.length;
      if (lapped === n && n > 1) stamp(g, carSprite(c.color), a.x + c.x * a.w, a.y, a.w * 0.45);
    }
    g.restore();
  }
  speedLines(g, p.speed, p.z);
  const shake = Math.abs(p.x) > 1 && p.speed > 0 ? Math.floor(p.z / 90) % 2 * 3 : 0;
  g.imageSmoothingEnabled = false;
  const moving = p.speed > 0;
  if (Math.abs(p.x) > 1 && moving) dust(g, p.z);
  g.save();
  g.translate(W / 2, H - 8 - shake);
  g.rotate(moving ? r.steer * 0.06 : 0);
  stamp(g, carSprite(p.color), 0, 0, 112);
  if (r.braking) {
    // acende a barra traseira (coordenadas do sprite 64x36 ampliado para 112)
    const k = 112 / 64;
    g.fillStyle = '#ff2a1a66'; g.fillRect(-26 * k, -19 * k, 52 * k, 9 * k);
    g.fillStyle = '#fff1c4'; g.fillRect(-23 * k, -16 * k, 46 * k, 2 * k);
  }
  g.restore();
  hud(g, r);
  minimap(g, r);
  dashboard(g, r);
  g.fillStyle = '#fff';
  if (r.countdown > 0 || r.time < 0.8) {
    g.textAlign = 'center'; g.font = 'bold 56px monospace';
    g.fillText(r.countdown > 0 ? String(Math.ceil(r.countdown)) : 'JÁ!', W / 2, H / 2 - 20);
  }
  if (p.finished !== null) {
    g.textAlign = 'center'; g.font = '24px monospace';
    g.fillText(`CHEGADA! ${position(r)}º lugar`, W / 2, H / 2 - 30);
    g.font = '12px monospace'; g.fillText('Enter ou toque na tela para voltar ao menu', W / 2, H / 2 - 8);
  }
}
