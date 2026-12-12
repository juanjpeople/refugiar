/**
 * Fases principales de la luna, calculadas en el dispositivo (sin Internet).
 * Algoritmo de Jean Meeus, "Astronomical Algorithms", cap. 49, con sus términos periódicos
 * principales: el error queda en pocos minutos, de sobra para marcar el día.
 */
export const moonPhases = ["new", "firstQuarter", "full", "lastQuarter"] as const;
export type MoonPhase = (typeof moonPhases)[number];

const RAD = Math.PI / 180;
const SYNODIC = 29.530588861;

function phaseJde(k: number): number {
  const q = Math.round((k - Math.floor(k)) * 4) % 4;
  const T = k / 1236.85;
  const E = 1 - 0.002516 * T - 0.0000074 * T * T;
  const M = (2.5534 + 29.1053567 * k - 0.0000014 * T * T) * RAD;
  const Mp = (201.5643 + 385.81693528 * k + 0.0107582 * T * T) * RAD;
  const F = (160.7108 + 390.67050284 * k - 0.0016118 * T * T) * RAD;
  const O = (124.7746 - 1.56375588 * k + 0.0020672 * T * T) * RAD;
  const s = Math.sin;
  let jde = 2451550.09766 + SYNODIC * k + 0.00015437 * T * T;
  if (q === 0 || q === 2) {
    const n = q === 0;
    jde +=
      (n ? -0.4072 : -0.40614) * s(Mp) +
      (n ? 0.17241 : 0.17302) * E * s(M) +
      (n ? 0.01608 : 0.01614) * s(2 * Mp) +
      (n ? 0.01039 : 0.01043) * s(2 * F) +
      (n ? 0.00739 : 0.00734) * E * s(Mp - M) -
      0.00514 * E * s(Mp + M) +
      0.00208 * E * E * s(2 * M) -
      0.00111 * s(Mp - 2 * F) -
      0.00057 * s(Mp + 2 * F) +
      0.00056 * E * s(2 * Mp + M) -
      0.00042 * s(3 * Mp) +
      0.00042 * E * s(M + 2 * F) +
      0.00038 * E * s(M - 2 * F) -
      0.00024 * E * s(2 * Mp - M) -
      0.00017 * s(O);
  } else {
    jde +=
      -0.62801 * s(Mp) +
      0.17172 * E * s(M) -
      0.01183 * E * s(Mp + M) +
      0.00862 * s(2 * Mp) +
      0.00804 * s(2 * F) +
      0.00454 * E * s(Mp - M) +
      0.00204 * E * E * s(2 * M) -
      0.0018 * s(Mp - 2 * F) -
      0.0007 * s(Mp + 2 * F) -
      0.0004 * s(3 * Mp) -
      0.00034 * E * s(2 * Mp - M) +
      0.00032 * E * s(M + 2 * F) +
      0.00032 * E * s(M - 2 * F) -
      0.00028 * E * E * s(Mp + 2 * M) +
      0.00027 * E * s(2 * Mp + M) -
      0.00017 * s(O);
    const c = Math.cos;
    const W = 0.00306 - 0.00038 * E * c(M) + 0.00026 * c(Mp) - 0.00002 * c(Mp - M) + 0.00002 * c(Mp + M) + 0.00002 * c(2 * F);
    jde += q === 1 ? W : -W;
  }
  return jde;
}

/** Instantes (ms) de cada fase principal entre `from` y `to`. */
export function moonPhaseTimes(from: number, to: number): { at: number; phase: MoonPhase }[] {
  const toK = (ms: number) => (ms / 86_400_000 + 2440587.5 - 2451550.09766) / SYNODIC;
  const out: { at: number; phase: MoonPhase }[] = [];
  for (let k = Math.floor(toK(from)) - 1; k <= Math.ceil(toK(to)) + 1; k++) {
    for (let q = 0; q < 4; q++) {
      const at = (phaseJde(k + q / 4) - 2440587.5) * 86_400_000;
      if (at >= from && at < to) out.push({ at, phase: moonPhases[q] });
    }
  }
  return out.sort((a, b) => a.at - b.at);
}
