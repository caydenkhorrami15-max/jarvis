import type { Country, GameState, War } from './types';
import { loadWorld } from '../map/geo';

export const clamp = (v: number, a: number, b: number) => (v < a ? a : v > b ? b : v);
export const pairKey = (a: number, b: number) => (a < b ? `${a}:${b}` : `${b}:${a}`);
export const sanctionKey = (from: number, to: number) => `${from}>${to}`;

export function getRel(s: GameState, a: number, b: number): number {
  return s.rel[a * s.countries.length + b];
}
export function setRel(s: GameState, a: number, b: number, v: number) {
  const n = s.countries.length;
  const x = Math.round(clamp(v, -100, 100));
  s.rel[a * n + b] = x;
  s.rel[b * n + a] = x;
}
/** Change relations now and shift the long-run baseline part of the way, so diplomacy sticks. */
export function addRel(s: GameState, a: number, b: number, d: number, stick = 0.5) {
  if (a === b) return;
  setRel(s, a, b, getRel(s, a, b) + d);
  const n = s.countries.length;
  const nb = clamp(s.baseRel[a * n + b] + d * stick, -100, 100);
  s.baseRel[a * n + b] = nb;
  s.baseRel[b * n + a] = nb;
}

export const alive = (s: GameState) => s.countries.filter((c) => c.alive);
export const worldGdp = (s: GameState) => s.countries.reduce((t, c) => t + (c.alive ? c.gdp : 0), 0);
export const gdpPerCap = (c: Country) => (c.gdp / Math.max(c.pop, 0.0001)) * 1000; // USD

export function hasPact(s: GameState, a: number, b: number) { return !!s.pacts[pairKey(a, b)]; }
export function hasTrade(s: GameState, a: number, b: number) { return !!s.trade[pairKey(a, b)]; }
export function sanctions(s: GameState, from: number, to: number) { return !!s.sanctions[sanctionKey(from, to)]; }

export function blocsOf(s: GameState, c: number) { return s.blocs.filter((b) => b.members.includes(c)); }

/** Everyone obliged to defend c: defensive bloc partners and bilateral pact partners. */
export function defenders(s: GameState, c: number, defs: { id: string; defensive: boolean }[]): number[] {
  const out = new Set<number>();
  for (const b of s.blocs) {
    const d = defs.find((x) => x.id === b.id);
    if (d?.defensive && b.members.includes(c)) b.members.forEach((m) => m !== c && out.add(m));
  }
  for (const k of Object.keys(s.pacts)) {
    const [a, b] = k.split(':').map(Number);
    if (a === c) out.add(b);
    if (b === c) out.add(a);
  }
  return [...out].filter((i) => s.countries[i].alive);
}

/** Purchasing-power style multiplier: cheaper soldiers and equipment in poorer countries. */
export function pppFactor(c: Country) {
  return clamp(Math.pow(50000 / Math.max(gdpPerCap(c), 500), 0.35), 1, 3);
}

export function power(c: Country): number {
  if (!c.alive) return 0;
  return c.equip * pppFactor(c) * c.tech + c.troops * 0.5;
}

export function warsOf(s: GameState, c: number): War[] {
  return s.wars.filter((w) => w.attackers.includes(c) || w.defenders.includes(c));
}
export function atWar(s: GameState, a: number, b: number): War | undefined {
  return s.wars.find((w) => (w.attackers.includes(a) && w.defenders.includes(b)) || (w.attackers.includes(b) && w.defenders.includes(a)));
}
export function sideOf(w: War, c: number): 'A' | 'D' | null {
  return w.attackers.includes(c) ? 'A' : w.defenders.includes(c) ? 'D' : null;
}

/** Can a reach b militarily: shared border, short sea crossing, or a global military. */
export function canReach(s: GameState, a: number, b: number): boolean {
  const w = loadWorld();
  const own = (x: number) => s.countries.filter((c) => c.owner === x).map((c) => c.id);
  const mine = own(a);
  const theirs = new Set(own(b));
  for (const m of mine) {
    if (w.adj[m].some((x) => theirs.has(x)) || w.near[m].some((x) => theirs.has(x))) return true;
  }
  return power(s.countries[a]) >= 2000;
}

export function rankBy(s: GameState, f: (c: Country) => number): number[] {
  return alive(s).sort((x, y) => f(y) - f(x)).map((c) => c.id);
}

export const monthName = (m: number) => {
  const names = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
  return `${names[((m % 12) + 12) % 12]} ${2026 + Math.floor(m / 12)}`;
};
export const shortMonth = (m: number) => {
  const names = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  return `${names[((m % 12) + 12) % 12]} ${2026 + Math.floor(m / 12)}`;
};

export function news(s: GameState, text: string, kind: GameState['news'][number]['kind']) {
  s.news.push({ month: s.month, text, kind });
  if (s.news.length > 400) s.news.splice(0, s.news.length - 400);
}
