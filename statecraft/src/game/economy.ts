import type { Rng } from './rng';
import type { Country, GameState } from './types';
import { BLOC_DEFS } from '../data/blocs';
import { clamp, gdpPerCap, news, sanctionKey } from './util';

export interface PolicyDef {
  id: string;
  name: string;
  about: string;
  /** Growth change, % points per year. */
  growth: number;
  approval: number;
  stability: number;
  /** Ongoing cost, % of GDP per year. */
  cost: number;
  troops?: number;
  popGrowth?: number;
  /** Halves the trade bonus while active. */
  tariffs?: boolean;
  available?: (c: Country) => boolean;
}

export const POLICIES: PolicyDef[] = [
  { id: 'conscription', name: 'Conscription', about: 'Draft citizens into the army. Troops rise by 60%.', growth: -0.3, approval: -4, stability: 0, cost: 0.2, troops: 1.6 },
  { id: 'martial', name: 'Martial law', about: 'Suspend civil liberties to restore order.', growth: -1.0, approval: -10, stability: 15, cost: 0.1 },
  { id: 'unity', name: 'National unity campaign', about: 'Flags, speeches and media blitz.', growth: 0, approval: 3, stability: 3, cost: 0.1 },
  { id: 'green', name: 'Green transition', about: 'Subsidise clean energy. Popular, and Europe likes it.', growth: -0.2, approval: 2, stability: 0, cost: 0.5 },
  { id: 'immigration', name: 'Open immigration', about: 'More workers and faster growth, some backlash.', growth: 0.4, approval: -3, stability: -1, cost: 0, popGrowth: 0.5 },
  { id: 'tariffs', name: 'Protective tariffs', about: 'Shield local industry. Halves your trade-deal gains.', growth: -0.3, approval: 2, stability: 0, cost: -0.3, tariffs: true },
  { id: 'anticorruption', name: 'Anti-corruption drive', about: 'Purge graft. Short-term chaos, long-term trust.', growth: 0.2, approval: 2, stability: -2, cost: 0.1 },
  { id: 'nuke', name: 'Nuclear weapons program', about: 'Three years to a bomb. Expect sanctions.', growth: -0.2, approval: 1, stability: 0, cost: 0.4, available: (c) => c.nukes === 0 },
];

export const policy = (id: string) => POLICIES.find((p) => p.id === id)!;

export function interestRate(c: Country): number {
  const ratio = (c.debt / Math.max(c.gdp, 0.001)) * 100;
  return clamp(
    c.baseYield + Math.max(0, ratio - 90) * 0.012 + Math.max(0, 45 - c.stability) * 0.05 + Math.max(0, c.inflation - 6) * 0.4,
    0.2, 40,
  );
}

/** Trade-partner sets for every country (deals plus trade blocs). */
function partnerSets(s: GameState): Set<number>[] {
  const sets = s.countries.map(() => new Set<number>());
  for (const k of Object.keys(s.trade)) {
    const i = k.indexOf(':');
    const a = +k.slice(0, i), b = +k.slice(i + 1);
    sets[a].add(b); sets[b].add(a);
  }
  for (const bl of s.blocs) {
    const def = BLOC_DEFS.find((d) => d.id === bl.id);
    if (!def?.trade) continue;
    for (const a of bl.members) for (const b of bl.members) if (a !== b) sets[a].add(b);
  }
  return sets;
}

/** Growth bonus from trade partners, weighted by partner economy size, for every country. */
export function tradeScores(s: GameState): number[] {
  const wg = s.countries.reduce((t, c) => t + (c.alive ? c.gdp : 0), 0);
  return partnerSets(s).map((set, id) => {
    let share = 0;
    for (const p of set) if (s.countries[p].alive) share += s.countries[p].gdp / wg;
    const mult = s.countries[id].policies.tariffs !== undefined ? 0.5 : 1;
    return Math.min(share * 2.2, 2.5) * mult;
  });
}
export const tradeScore = (s: GameState, id: number) => tradeScores(s)[id];

/** Growth penalty from sanctions placed on each country (and a small cost of sanctioning others). */
export function sanctionScores(s: GameState): number[] {
  const wg = s.countries.reduce((t, c) => t + (c.alive ? c.gdp : 0), 0);
  const on = s.countries.map(() => 0), by = s.countries.map(() => 0);
  for (const k of Object.keys(s.sanctions)) {
    const i = k.indexOf('>');
    const f = +k.slice(0, i), t = +k.slice(i + 1);
    if (s.countries[f].alive) on[t] += s.countries[f].gdp / wg;
    if (s.countries[t].alive) by[f] += s.countries[t].gdp / wg;
  }
  return on.map((v, id) => Math.min(v * 6, 7) + Math.min(by[id] * 0.8, 1));
}
export const sanctionScore = (s: GameState, id: number) => sanctionScores(s)[id];

export interface EconCtx { trade: number[]; sanc: number[]; annexedPop: number[] }
export function econCtx(s: GameState): EconCtx {
  const annexedPop = s.countries.map(() => 0);
  for (const c of s.countries) if (c.annexed && !c.alive) annexedPop[c.owner] += c.annexed.pop;
  return { trade: tradeScores(s), sanc: sanctionScores(s), annexedPop };
}

/** Growth drag from fighting wars. */
export function warDrag(s: GameState, id: number): number {
  let d = 0;
  for (const w of s.wars) {
    const leadA = w.attackers[0], leadD = w.defenders[0];
    if (id === leadD) d += 3.0 * (1 - Math.min(0, w.score) / 200) * (w.score > 0 ? 1 + w.score / 100 : 1);
    else if (id === leadA) d += 1.2 + Math.max(0, -w.score) / 60;
    else if (w.attackers.includes(id) || w.defenders.includes(id)) d += 0.4;
  }
  return Math.min(d, 9);
}

function trendTarget(c: Country) {
  const g = gdpPerCap(c);
  return g < 3000 ? 5.2 : g < 10000 ? 4.3 : g < 25000 ? 3.0 : g < 50000 ? 2.0 : 1.5;
}

function policySum(c: Country, k: 'growth' | 'approval' | 'stability' | 'cost'): number {
  let t = 0;
  for (const id of Object.keys(c.policies)) {
    const p = POLICIES.find((x) => x.id === id);
    if (!p) continue;
    let v = p[k];
    if (k === 'approval' && id === 'martial' && c.gov === 'D') v -= 5;
    if (k === 'approval' && id === 'unity' && c.gov !== 'D') v += 2;
    t += v;
  }
  return t;
}

export function budget(c: Country) {
  const interest = (c.debt * interestRate(c)) / 100;
  const programs = (c.gdp * (c.spend.mil + c.spend.social + c.spend.infra + c.spend.research + policySum(c, 'cost'))) / 100;
  const revenue = (c.gdp * c.tax) / 100;
  return { revenue, programs, interest, balance: revenue - programs - interest };
}

export function annexedPop(s: GameState, id: number) {
  return s.countries.reduce((t, c) => t + (c.annexed && c.owner === id ? c.annexed.pop : 0), 0);
}

export function stepEconomy(s: GameState, c: Country, rng: Rng, ctx: EconCtx = econCtx(s)) {
  const sp = c.spend, b = c.base;
  let g = c.trend;
  g += clamp((sp.infra - b.infra) * 0.25, -1.5, 1.5);
  g += clamp((sp.research - b.research) * 0.35, -1, 1.5);
  const dt = c.tax - b.tax;
  g -= dt > 0 ? dt * 0.12 : dt * 0.08;
  g -= Math.max(0, sp.mil - Math.max(4, b.mil)) * 0.08;
  g += ctx.trade[c.id] - c.startTrade;
  g -= ctx.sanc[c.id] - c.startSanction;
  g -= warDrag(s, c.id) - c.startWarDrag;
  g += c.shock;
  if (c.stability < 40) g -= (40 - c.stability) * 0.04;
  g += (c.tech - c.startTech) * 3;
  const ratio = (c.debt / c.gdp) * 100;
  if (ratio > 150 && gdpPerCap(c) < 30000) g -= (ratio - 150) * 0.01;
  if (c.inflation > 15) g -= (c.inflation - 15) * 0.02;
  g += policySum(c, 'growth');
  g += rng.gauss() * 0.4;
  g = clamp(g, -25, 30);
  c.growth = g;
  c.gdp = Math.max(0.01, c.gdp * Math.pow(1 + g / 100, 1 / 12));
  const popG = c.popGrowth + (c.policies.immigration !== undefined ? 0.5 : 0);
  c.pop = Math.max(0.0005, c.pop * (1 + popG / 1200));
  c.trend += (trendTarget(c) - c.trend) * 0.003;
  c.shock *= 0.93;
  c.mood *= 0.9;

  // Budget
  const bud = budget(c);
  c.treasury += bud.balance / 12;
  if (c.treasury < 0) { c.debt += -c.treasury; c.treasury = 0; }
  const deficitPct = (-bud.balance / c.gdp) * 100;

  // Prices and jobs
  const sanc = ctx.sanc[c.id] - c.startSanction;
  const infTarget = c.baseInflation + Math.max(0, deficitPct - 4) * 0.35 + Math.max(0, g - c.trend - 1) * 0.4 + Math.max(0, sanc) * 0.8;
  c.inflation += (infTarget - c.inflation) * 0.05;
  c.inflation = clamp(c.inflation, -2, 500);
  const uTarget = c.naturalUnemp - (g - c.trend) * 0.5;
  c.unemployment = clamp(c.unemployment + (uTarget - c.unemployment) * 0.1, 0.5, 50);

  // Approval
  let a = 50;
  a += clamp((g - c.trend) * 3 + (g < 0 ? g * 1.5 : 1), -15, 10);
  a -= (c.unemployment - c.naturalUnemp) * 1.5;
  a -= Math.max(0, c.inflation - Math.max(4, c.baseInflation)) * 0.5;
  a += clamp((sp.social - b.social) * 2.0, -15, 12);
  a -= dt > 0 ? dt * 1.6 : dt * 1.0;
  a -= c.weariness;
  a += c.mood;
  a += policySum(c, 'approval');
  c.approval = clamp(c.approval + (a - c.approval) * 0.12, 2, 98);

  // Stability
  const occ = ctx.annexedPop[c.id];
  const unrest = Math.min(25, (occ / Math.max(c.pop - occ, 0.001)) * 40);
  let st = (c.gov === 'A' || c.gov === 'M' ? 60 : 55) + c.stabBias * 0.7 + (c.approval - 50) * 0.6 - unrest;
  if (c.inflation > 30) st -= 10;
  if (s.wars.some((w) => (w.attackers[0] === c.id && w.score < -50) || (w.defenders[0] === c.id && w.score > 50))) st -= 10;
  st += policySum(c, 'stability');
  c.stability = clamp(c.stability + (st - c.stability) * 0.06, 1, 99);
  c.stabBias *= 0.997;

  // Military
  c.equip += (c.gdp * sp.mil) / 100 / 12;
  c.equip *= 1 - 0.07 / 12;
  const troopsMult = c.policies.conscription !== undefined ? 1.6 : 1;
  const tTarget = c.baseTroops * troopsMult * Math.sqrt(Math.max(sp.mil, 0.05) / Math.max(b.mil, 0.05));
  c.troops = Math.max(0, c.troops + (Math.min(tTarget, c.pop * 1000 * 0.05) - c.troops) * 0.03);
  c.tech += 0.00025 + sp.research * 0.00045;
  c.weariness = Math.max(0, c.weariness - (s.wars.some((w) => w.attackers.includes(c.id) || w.defenders.includes(c.id)) ? 0 : 0.4));

  // Weapons program
  if (c.policies.nuke !== undefined) {
    c.nukeProgress += 100 / 36;
    if (c.nukeProgress >= 100) {
      c.nukes = 20;
      c.nukeProgress = 0;
      delete c.policies.nuke;
      news(s, `${c.name} tests its first nuclear weapon. The world reacts with alarm.`, c.id === s.player ? 'you' : 'war');
      for (const o of s.countries) {
        if (!o.alive || o.id === c.id) continue;
        if (o.nukes > 0 || o.gov === 'D') {
          const n = s.countries.length;
          s.rel[o.id * n + c.id] = s.rel[c.id * n + o.id] = clamp(s.rel[o.id * n + c.id] - 25, -100, 100);
          if (o.iso3 === 'USA' && s.rel[o.id * n + c.id] < 20) s.sanctions[sanctionKey(o.id, c.id)] = 1;
        }
      }
    }
  }
}
