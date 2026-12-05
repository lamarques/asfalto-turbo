export interface Track {
  name: string;
  description: string;
  /** [quantidade de segmentos, intensidade da curva] */
  parts: [number, number][];
}

export const TRACKS: Track[] = [
  { name: 'Serra do Entardecer', description: 'curvas médias', parts: [[80, 0], [60, 2], [40, 0], [70, -3], [50, 0], [60, 4], [40, -2], [100, 0]] },
  { name: 'Litoral Norte', description: 'curvas longas', parts: [[100, 0], [140, 1.5], [60, 0], [120, -1.5], [60, 0], [100, 2], [40, 0]] },
  { name: 'Metrópole Noturna', description: 'curvas fechadas', parts: [[60, 0], [35, 5], [30, 0], [35, -5], [25, 0], [40, 4.5], [40, 0], [30, -4], [30, 5], [75, 0]] },
];
