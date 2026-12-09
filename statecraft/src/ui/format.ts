import { fmtB } from '../game/diplomacy';
import type { Country, Gov } from '../game/types';

export const esc = (s: string | number) => String(s).replace(/[&<>"']/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[ch]!);
export const flag = (iso2: string) => (/^[A-Z]{2}$/i.test(iso2) ? String.fromCodePoint(...[...iso2.toUpperCase()].map((c) => 0x1f1e6 + c.charCodeAt(0) - 65)) : '🏳');
export const money = (bn: number) => `${bn < 0 ? '−' : ''}$${fmtB(Math.abs(bn))}`;
export const people = (m: number) => (m >= 1000 ? `${(m / 1000).toFixed(2)}B` : m >= 1 ? `${m.toFixed(m >= 100 ? 0 : 1)}M` : `${Math.max(1, Math.round(m * 1000))}K`);
export const pct = (v: number, d = 1) => `${v.toFixed(d)}%`;
export const signed = (v: number, d = 1) => `${v >= 0 ? '+' : '−'}${Math.abs(v).toFixed(d)}`;
export const usd = (v: number) => `$${Math.round(v).toLocaleString('en-US')}`;
export const GOV: Record<Gov, string> = { D: 'Democracy', H: 'Hybrid regime', A: 'Authoritarian state', M: 'Absolute monarchy' };
export const REGION: Record<string, string> = {
  NA: 'North America', CA: 'Central America & Caribbean', SA: 'South America', WE: 'Western Europe', EE: 'Eastern Europe',
  ME: 'Middle East', NAF: 'North Africa', SSA: 'Sub-Saharan Africa', CAS: 'Central Asia & Caucasus', SAS: 'South Asia',
  EAS: 'East Asia', SEA: 'Southeast Asia', OCE: 'Oceania',
};
export function relLabel(r: number) {
  return r >= 75 ? 'Close friends' : r >= 40 ? 'Friendly' : r >= 10 ? 'Cordial' : r > -10 ? 'Neutral' : r > -40 ? 'Cool' : r > -70 ? 'Hostile' : 'Bitter enemies';
}
export function cls(v: number, good: number, bad: number) {
  return v >= good ? 'up' : v <= bad ? 'down' : '';
}
export const name = (c: Country) => `${flag(c.iso2)} ${esc(c.name)}`;

export function sparkline(values: number[]) {
  if (values.length < 2) return '<svg viewBox="0 0 100 40" aria-hidden="true"></svg>';
  const lo = Math.min(...values), hi = Math.max(...values);
  const span = hi - lo || 1;
  const pts = values.map((v, i) => `${((i / (values.length - 1)) * 100).toFixed(2)},${(38 - ((v - lo) / span) * 36).toFixed(2)}`).join(' ');
  return `<svg viewBox="0 0 100 40" preserveAspectRatio="none" aria-hidden="true"><polyline points="${pts}" fill="none" stroke="currentColor" stroke-width="2" vector-effect="non-scaling-stroke" stroke-linejoin="round"/></svg>`;
}
