import { LAPS, MAX_SPEED, SEG, position, rpm, trackOutline, type Race } from './sim';

let outline: [number, number][] | null = null;

function minimap(g: CanvasRenderingContext2D, r: Race) {
  outline ??= trackOutline(r.curves);
  const at = (z: number) => outline![Math.floor(z / SEG) % outline!.length];
  const pos = ([x, y]: [number, number]): [number, number] => [10 + x * 70, 32 + y * 70];
  g.strokeStyle = '#fff'; g.lineWidth = 3; g.beginPath();
  outline.forEach((p) => g.lineTo(...pos(p)));
  g.closePath(); g.stroke();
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

function drawCar(g: CanvasRenderingContext2D, x: number, y: number, w: number, color: string) {
  const h = w * 0.5;
  g.fillStyle = '#111'; g.fillRect(x - w / 2, y - h * 0.35, w * 0.22, h * 0.35); g.fillRect(x + w * 0.28, y - h * 0.35, w * 0.22, h * 0.35);
  g.fillStyle = color; g.fillRect(x - w * 0.45, y - h * 0.7, w * 0.9, h * 0.5);
  g.fillStyle = '#bfe6ff'; g.fillRect(x - w * 0.25, y - h, w * 0.5, h * 0.3);
}

export function render(g: CanvasRenderingContext2D, r: Race): void {
  const p = r.player;
  g.fillStyle = '#6ec6ff'; g.fillRect(0, 0, W, H);
  g.fillStyle = '#2f8f46'; g.fillRect(0, H / 2, W, H / 2);
  const base = Math.floor(p.z / SEG), offset = (p.z % SEG) / SEG;
  const project = (n: number, shift: number) => {
    const scale = DEPTH / Math.max(1, n * SEG - offset * SEG + SEG);
    return { x: W / 2 + scale * (shift - p.x * ROAD) * W / 2, y: H / 2 + scale * CAM * H / 2, w: scale * ROAD * W / 2 };
  };
  const segs: { near: ReturnType<typeof project>; far: ReturnType<typeof project>; i: number }[] = [];
  let shift = 0, dx = -r.curves[base % r.curves.length] * offset;
  for (let n = 0; n < DRAW; n++) {
    const near = project(n, shift);
    shift += dx; dx += r.curves[(base + n) % r.curves.length];
    segs.push({ near, far: project(n + 1, shift), i: base + n });
  }
  for (let n = DRAW - 1; n >= 0; n--) {
    const { near: a, far: b, i } = segs[n];
    const alt = Math.floor(i / 3) % 2 === 0;
    g.fillStyle = alt ? '#2f8f46' : '#37a352'; g.fillRect(0, b.y, W, a.y - b.y + 1);
    quad(g, alt ? '#fff' : '#d33', a.x, a.y, a.w * 1.12, b.x, b.y, b.w * 1.12);
    quad(g, i % r.curves.length < 3 ? '#fff' : '#555', a.x, a.y, a.w, b.x, b.y, b.w);
    if (alt) quad(g, '#eee', a.x, a.y, a.w * 0.02, b.x, b.y, b.w * 0.02);
    for (const c of r.rivals) {
      const ahead = Math.floor(c.z / SEG) - base;
      const lapped = ((ahead % r.curves.length) + r.curves.length) % r.curves.length;
      if (lapped === n && n > 1) drawCar(g, a.x + c.x * a.w, a.y, a.w * 0.4, c.color);
    }
  }
  drawCar(g, W / 2, H - 12, 90, p.color);
  g.fillStyle = '#000a'; g.fillRect(0, 0, W, 22);
  g.fillStyle = '#fff'; g.font = '12px monospace'; g.textAlign = 'left';
  const lap = Math.min(LAPS, Math.floor(p.z / r.length) + 1);
  g.fillText(`POS ${position(r)}/${r.rivals.length + 1}  VOLTA ${lap}/${LAPS}  ${Math.round((p.speed / MAX_SPEED) * 280)} km/h  ${r.manual ? 'MAN' : 'AUTO'} ${r.gear}  ${r.time.toFixed(1)}s`, 8, 15);
  minimap(g, r);
  const level = rpm(r);
  g.fillStyle = '#000a'; g.fillRect(W - 112, 28, 104, 10);
  g.fillStyle = level > 0.9 ? '#ff4136' : '#2ecc40'; g.fillRect(W - 110, 30, 100 * level, 6);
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
