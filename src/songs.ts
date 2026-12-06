// Trilhas originais do Asfalto Turbo, compostas para este projeto. Só dados, sem DOM.
import type { Theme } from './game/tracks';

export interface Song {
  /** duração de uma semicolcheia, em segundos */
  step: number;
  /** notas MIDI, uma por semicolcheia; 0 é pausa. Os arrays têm o mesmo tamanho. */
  bass: number[]; lead: number[];
  /** um compasso de 16 passos: 'x' toca, '.' silencia */
  kick: string; snare: string; hat: string;
  bassWave: OscillatorType; leadWave: OscillatorType;
  /** duração das notas, em passos */
  bassLength: number; leadLength: number;
}

const notes = (text: string) => text.trim().split(/\s+/).map((n) => (n === '.' ? 0 : Number(n)));

export const SONGS: Record<Theme, Song> = {
  // inspirada no baião: zabumba sincopada, triângulo e modo mixolídio
  serra: {
    step: 0.135, kick: 'x..x....x..x....', snare: '......x.......x.', hat: 'x.xxx.xxx.xxx.xx',
    bassWave: 'triangle', leadWave: 'square', bassLength: 2, leadLength: 1.6,
    bass: notes(`43 . . 43 . . 50 . 43 . . 43 . . 50 .  43 . . 43 . . 50 . 43 . . 43 . . 50 .
                 48 . . 48 . . 55 . 48 . . 48 . . 55 .  43 . . 43 . . 50 . 41 . . 41 . . 48 .`),
    lead: notes(`67 . 71 74 . 74 76 . 77 . 76 74 . 71 . .  67 . 71 74 . 76 74 . 71 . 69 67 . . . .
                 72 . 76 79 . 79 77 . 76 . 74 72 . 76 . .  74 . 71 67 . 69 71 . 69 . 65 67 . . . .`),
  },
  // inspirada na bossa nova, acelerada: baixo na tônica e quinta, aro sincopado, acordes com sétima
  litoral: {
    step: 0.12, kick: 'x......xx......x', snare: 'x..x..x...x..x..', hat: 'x.x.x.x.x.x.x.x.',
    bassWave: 'sine', leadWave: 'triangle', bassLength: 3, leadLength: 2.5,
    bass: notes(`48 . . . . . . 43 48 . . . . . . 43  50 . . . . . . 45 50 . . . . . . 45
                 52 . . . . . . 47 45 . . . . . . 52  50 . . . . . . 45 43 . . . . . . 50`),
    lead: notes(`76 . . 71 . . 74 . . . 72 . 71 . . .  77 . . 72 . . 76 . . . 74 . 72 . . .
                 79 . . 74 . . 78 . 76 . . 72 . . 71 .  69 . . 72 . . 74 . 71 . . . . . . .`),
  },
  // inspirada no xote: compasso arrastado, zabumba no tempo e triângulo, modo mixolídio
  sertao: {
    step: 0.15, kick: 'x.....x.x.....x.', snare: '....x.......x...', hat: 'x.x.xxx.x.x.xxx.',
    bassWave: 'triangle', leadWave: 'square', bassLength: 2.5, leadLength: 1.8,
    bass: notes(`38 . . . . . 45 . 38 . . . . . 45 .  38 . . . . . 45 . 36 . . . . . 43 .
                 43 . . . . . 50 . 43 . . . . . 50 .  36 . . . . . 43 . 38 . . . . . 45 .`),
    lead: notes(`74 . . 69 . . 74 76 78 . . . 76 . 74 .  74 . 78 . 81 . . 78 76 . . . 72 . . .
                 79 . . 74 . . 79 81 83 . 81 . 79 . 78 .  76 . 72 . 76 . 74 . 74 . . . . . . .`),
  },
  // synthwave: baixo em oitavas, bumbo e caixa marcados, tom menor
  metropole: {
    step: 0.125, kick: 'x...x...x...x...', snare: '....x.......x...', hat: '..x...x...x...x.',
    bassWave: 'sawtooth', leadWave: 'square', bassLength: 1.5, leadLength: 3,
    bass: notes(`33 . 45 . 33 . 45 . 33 . 45 . 33 . 45 .  29 . 41 . 29 . 41 . 29 . 41 . 29 . 41 .
                 36 . 48 . 36 . 48 . 36 . 48 . 36 . 48 .  31 . 43 . 31 . 43 . 31 . 43 . 32 . 44 .`),
    lead: notes(`69 . . . . . 72 . 76 . . . . . . .  77 . . . . . 76 . 72 . . . . . . .
                 76 . . . . . 79 . 84 . . . 83 . . .  79 . . . 74 . . . 76 . . . 80 . . .`),
  },
};
