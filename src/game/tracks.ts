export type Theme = 'serra' | 'litoral' | 'metropole' | 'sertao';

export interface Track {
  name: string;
  description: string;
  theme: Theme;
  /** voltas da corrida; 3 se omitido */
  laps?: number;
  /** [quantidade de segmentos, intensidade da curva] */
  parts: [number, number][];
  /** [segmento inicial, comprimento, altura]; cada morro começa e termina no nível zero */
  hills: [number, number, number][];
}

export const TRACKS: Track[] = [
  { name: 'Serra do Entardecer', description: 'curvas médias', theme: 'serra', parts: [[80, 0], [60, 2], [40, 0], [70, -3], [50, 0], [60, 4], [40, -2], [100, 0]], hills: [[40, 90, 3500], [180, 80, 2400], [330, 110, 4200]] },
  { name: 'Litoral Norte', description: 'curvas longas', theme: 'litoral', parts: [[100, 0], [140, 1.5], [60, 0], [120, -1.5], [60, 0], [100, 2], [40, 0]], hills: [[200, 140, 1300]] },
  { name: 'Metrópole Noturna', description: 'curvas fechadas', theme: 'metropole', parts: [[60, 0], [35, 5], [30, 0], [35, -5], [25, 0], [40, 4.5], [40, 0], [30, -4], [30, 5], [75, 0]], hills: [[30, 30, 900], [120, 30, 900], [250, 40, 1500], [330, 30, 900]] },
  { name: 'Sertão do Meio-Dia', description: '5 voltas, pista longa', theme: 'sertao', laps: 5,
    parts: [[140, 0], [90, 2.5], [120, 0], [60, -4], [50, 4], [160, 0], [130, -2], [80, 0], [70, 5], [100, 0], [120, -3], [80, 0]],
    hills: [[60, 120, 2600], [330, 90, 3400], [440, 70, 1800], [700, 160, 4500], [980, 100, 2200]] },
];
