// Arte original do Asfalto Turbo, desenhada por código e pré-renderizada como pixel art.
export type Sprite = HTMLCanvasElement;

function sprite(w: number, h: number, paint: (g: CanvasRenderingContext2D) => void): Sprite {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  paint(c.getContext('2d')!);
  return c;
}

function poly(g: CanvasRenderingContext2D, color: string, pts: number[]) {
  g.fillStyle = color; g.beginPath();
  for (let i = 0; i < pts.length; i += 2) g.lineTo(pts[i], pts[i + 1]);
  g.fill();
}

const box = (g: CanvasRenderingContext2D, color: string, x: number, y: number, w: number, h: number) => {
  g.fillStyle = color; g.fillRect(x, y, w, h);
};

const cache = new Map<string, Sprite>();

/** Traseira do carro: barra de luz única, aerofólio alto e escape central. */
export function carSprite(color: string): Sprite {
  let s = cache.get(color);
  if (s) return s;
  s = sprite(64, 36, (g) => {
    box(g, '#0006', 3, 32, 58, 4);
    box(g, '#141418', 3, 22, 12, 12); box(g, '#141418', 49, 22, 12, 12);
    poly(g, '#101018', [14, 15, 20, 3, 44, 3, 50, 15]);
    poly(g, color, [17, 14, 21, 4, 43, 4, 47, 14]);
    poly(g, '#25405c', [20, 13, 23, 6, 41, 6, 44, 13]);
    poly(g, '#8fd0f0', [23, 7, 31, 7, 26, 12, 21, 12]);
    poly(g, '#101018', [1, 29, 3, 17, 12, 13, 52, 13, 61, 17, 63, 29]);
    poly(g, color, [3, 28, 5, 18, 13, 15, 51, 15, 59, 18, 61, 28]);
    box(g, '#fff5', 13, 15, 38, 2); box(g, '#0004', 4, 25, 56, 4);
    box(g, '#101018', 8, 10, 48, 4); box(g, color, 9, 11, 46, 2);
    box(g, '#101018', 15, 13, 2, 4); box(g, '#101018', 47, 13, 2, 4);
    box(g, '#101018', 7, 19, 50, 5); box(g, '#ff3b30', 9, 20, 46, 3); box(g, '#ffb3a8', 9, 20, 46, 1);
    box(g, '#f2f2e8', 25, 25, 14, 4); box(g, '#303038', 28, 26, 8, 2);
    box(g, '#101018', 8, 29, 48, 3); box(g, '#b8b8c0', 29, 30, 6, 3);
  });
  cache.set(color, s);
  return s;
}

/** Perfil usado no menu. */
export function sideSprite(color: string): Sprite {
  return sprite(72, 28, (g) => {
    poly(g, '#101018', [2, 21, 4, 12, 20, 10, 30, 3, 48, 3, 60, 10, 69, 11, 70, 21]);
    poly(g, color, [4, 20, 6, 14, 21, 12, 31, 5, 47, 5, 59, 12, 67, 13, 68, 20]);
    poly(g, '#25405c', [25, 11, 32, 6, 46, 6, 54, 11]);
    box(g, '#fff6', 7, 14, 58, 1); box(g, '#ff3b30', 4, 15, 3, 3); box(g, '#ffe680', 64, 14, 4, 3);
    for (const x of [17, 55]) {
      for (const [r, c] of [[7, '#141418'], [4, '#c8c8d0'], [1.5, '#50505a']] as const) {
        g.fillStyle = c; g.beginPath(); g.arc(x, 20, r, 0, 7); g.fill();
      }
    }
  });
}

export const palm = () => sprite(48, 72, (g) => {
  poly(g, '#7a4a22', [21, 72, 24, 22, 28, 22, 29, 72]);
  for (let y = 28; y < 70; y += 6) box(g, '#5a3418', 22, y, 6, 2);
  for (const [x, y] of [[0, 30], [3, 8], [24, 0], [45, 8], [48, 30]]) {
    poly(g, '#14703a', [24, 20, (x + 24) / 2, Math.min(y, 20) - 6, x, y, (x + 24) / 2, (y + 20) / 2 + 4]);
    poly(g, '#2fa84f', [24, 20, (x + 24) / 2, Math.min(y, 20) - 4, x, y]);
  }
});

export const bush = () => sprite(32, 18, (g) => {
  for (const [x, y, r, c] of [[8, 12, 8, '#1d6b34'], [23, 12, 9, '#1d6b34'], [16, 9, 9, '#2c8c46'], [13, 6, 3, '#57b862']] as const) {
    g.fillStyle = c; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill();
  }
});

/** Placa de curva, no padrão amarelo e preto. dir: -1 esquerda, 1 direita. */
export const curveSign = (dir: number) => sprite(32, 40, (g) => {
  box(g, '#777', 14, 24, 4, 16); box(g, '#111', 0, 0, 32, 26); box(g, '#ffcc00', 2, 2, 28, 22);
  g.translate(16, 13); g.scale(dir, 1);
  for (const x of [-10, 0]) poly(g, '#111', [x, -8, x + 5, -8, x + 11, 0, x + 5, 8, x, 8, x + 6, 0]);
});

/** Faixa de horizonte que se repete na horizontal. */
export function ridge(color: string, light: string, height: number, waves: number, seed: number): Sprite {
  return sprite(480, height, (g) => {
    for (let x = 0; x < 480; x += 2) {
      const a = (x / 480) * Math.PI * 2;
      const top = Math.round(height * (0.45 - 0.25 * Math.sin(a * waves + seed) - 0.15 * Math.sin(a * (waves * 2 + 1) + seed * 3)));
      box(g, color, x, top, 2, height - top); box(g, light, x, top, 2, 3);
    }
  });
}

/** Faixa de mar no horizonte, com reflexos. */
export const sea = () => sprite(480, 28, (g) => {
  box(g, '#1d7fb8', 0, 0, 480, 28); box(g, '#8fd8ee', 0, 0, 480, 2); box(g, '#1a6a9e', 0, 14, 480, 14);
  for (let i = 0; i < 90; i++) box(g, '#bfeaf5', (i * 97) % 476, 4 + ((i * 13) % 22), 4 + (i % 3) * 2, 1);
});

/** Silhueta de prédios que se repete na horizontal; janelas acesas. */
export const skyline = (color: string, lit: string, height: number, seed: number) => sprite(480, height, (g) => {
  for (let x = 0, i = seed; x < 480; i++) {
    const w = Math.min(480 - x, 24 + ((i * 17) % 22));
    const h = Math.round(height * (0.35 + ((i * 29) % 60) / 100));
    box(g, color, x, height - h, w, h);
    for (let wy = height - h + 4; wy < height - 3; wy += 6) {
      for (let wx = x + 3; wx < x + w - 3; wx += 6) if ((wx * 7 + wy * 3 + i) % 5 < 2) box(g, lit, wx, wy, 2, 3);
    }
    x += w;
  }
});

export const umbrella = () => sprite(40, 40, (g) => {
  box(g, '#e8e0d0', 19, 12, 3, 28);
  poly(g, '#e8433a', [2, 18, 8, 7, 20, 3, 32, 7, 38, 18]);
  poly(g, '#fff4e0', [14, 18, 17, 6, 20, 3, 23, 6, 26, 18]);
});

export const lamp = () => sprite(24, 72, (g) => {
  box(g, '#555a70', 11, 8, 3, 64); box(g, '#555a70', 4, 6, 17, 3);
  box(g, '#ffe9a0', 2, 9, 8, 4); box(g, '#ffe9a044', 0, 13, 12, 5);
});

export const building = () => sprite(40, 80, (g) => {
  box(g, '#1b1d3a', 2, 6, 36, 74); box(g, '#2c2f57', 2, 6, 36, 3);
  for (let y = 14; y < 74; y += 9) for (let x = 6; x < 34; x += 8) box(g, (x + y * 3) % 7 < 4 ? '#ffd76a' : '#2c2f57', x, y, 4, 5);
  box(g, '#ff4fa3', 8, 1, 24, 4);
});

/** Chapadas de topo reto que se repetem na horizontal. */
export const mesa = (color: string, top: string, height: number, seed: number) => sprite(480, height, (g) => {
  box(g, color, 0, height - 6, 480, 6);
  for (let x = 8, i = seed; x < 420; i++) {
    const w = 40 + ((i * 23) % 50), h = Math.round(height * (0.45 + ((i * 31) % 55) / 100));
    poly(g, color, [x, height, x + 10, height - h, x + w - 10, height - h, x + w, height]);
    box(g, top, x + 10, height - h, w - 20, 3);
    x += w + 8 + ((i * 11) % 30);
  }
});

/** Mandacaru. */
export const cactus = () => sprite(40, 72, (g) => {
  const green = '#2f7d45', light = '#4fa866';
  box(g, green, 16, 4, 8, 68); box(g, light, 18, 6, 2, 64);
  box(g, green, 4, 22, 6, 22); box(g, green, 4, 38, 14, 6); box(g, light, 6, 24, 2, 18);
  box(g, green, 30, 12, 6, 20); box(g, green, 22, 28, 14, 6); box(g, light, 32, 14, 2, 16);
  box(g, '#ff6f91', 18, 2, 4, 3);
});

export const rock = () => sprite(40, 22, (g) => {
  poly(g, '#8a5a44', [2, 22, 8, 8, 18, 2, 30, 7, 38, 22]);
  poly(g, '#b07a5c', [8, 8, 18, 2, 22, 11, 12, 14]);
});
