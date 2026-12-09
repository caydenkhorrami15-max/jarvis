import { COUNTRY_DEFS } from '../data/countries';
import { BLOC_DEFS, DEFENSE_PACTS, RELATIONS, STARTING_WARS } from '../data/blocs';
import { Rng } from './rng';
import type { Country, GameState } from './types';
import { clamp, pairKey, sanctionKey } from './util';
import { interestRate, sanctionScores, tradeScores, warDrag } from './economy';

const INFLATION: Record<string, number> = {
  TUR: 30, ARG: 25, IRN: 40, VEN: 150, ZWE: 30, SDN: 100, EGY: 14, NGA: 20, ETH: 15, PAK: 6, RUS: 7,
  UKR: 10, LBN: 15, MMR: 25, SSD: 50, MWI: 25, GHA: 12, AGO: 20, HTI: 25, YEM: 20, SYR: 40, CUB: 30,
  LAO: 10, BOL: 15, SUR: 12, BLR: 6, KAZ: 9, UZB: 9, BRA: 4.5, COL: 5, IND: 3.5, JPN: 2.5, USA: 2.8,
  GBR: 3.4, CHN: 0.3, DEU: 2.1, FRA: 1.2, KEN: 5, ZMB: 12, MOZ: 5, AFG: 5, PRK: 10, SLE: 10, BDI: 25,
  ERI: 10, LKA: 3, BGD: 8, ROU: 6, HUN: 4.5, MNG: 8, GEO: 4, KGZ: 7, TJK: 4, TKM: 8, AZE: 5, ARM: 3,
};
const UNEMPLOYMENT: Record<string, number> = {
  ZAF: 32, ESP: 10.5, GRC: 9, TUR: 8.5, IRN: 9, EGY: 6.5, SDN: 30, PSE: 40, AFG: 15, YEM: 18, SYR: 20,
  LBN: 12, JOR: 21, TUN: 16, MAR: 13, DZA: 11, IRQ: 15, ARM: 13, GEO: 13, BIH: 13, XKX: 11, MKD: 12,
  SRB: 8.5, COL: 9, BRA: 6.2, ARG: 7, CHL: 8.5, ITA: 6, FRA: 7.5, SWE: 8.5, FIN: 9, USA: 4.3, DEU: 3.6,
  JPN: 2.5, KOR: 2.8, CHN: 5.2, IND: 5, GBR: 4.8, CAN: 6.8, MEX: 2.7, RUS: 2.3, UKR: 12, POL: 3, CZE: 3,
  NAM: 30, BWA: 25, LSO: 30, SWZ: 30, HTI: 15, DOM: 5, NGA: 5, KEN: 6, SAU: 7, IRL: 4.5, NLD: 3.8,
  CHE: 2.9, AUS: 4.2, NZL: 5.2, PHL: 4, IDN: 4.8, VNM: 2.3, THA: 1, MYS: 3.1, SGP: 2, ISR: 3, PAK: 7,
  BGD: 4.7, LKA: 4.5, ETH: 8, NPL: 11, CUB: 2, VEN: 6, PER: 6.5, ECU: 4, BOL: 5, URY: 7.5, PRY: 6,
};
const POP_GROWTH_REGION: Record<string, number> = {
  SSA: 2.5, SAS: 1.0, ME: 1.6, NAF: 1.5, SA: 0.6, CA: 0.9, EAS: -0.1, WE: 0.2, EE: -0.3, NA: 0.5,
  SEA: 0.8, OCE: 1.1, CAS: 1.4,
};
const POP_GROWTH: Record<string, number> = {
  JPN: -0.5, KOR: -0.2, CHN: -0.1, RUS: -0.4, UKR: -1.0, ITA: -0.2, DEU: 0.0, USA: 0.5, IND: 0.8,
  PAK: 1.9, NGA: 2.3, POL: -0.3, TWN: -0.2, THA: 0.0, CUB: -0.5, BGR: -0.8, SRB: -0.6, ISR: 1.5,
};
const STABILITY: Record<string, number> = {
  SDN: 15, SSD: 20, YEM: 15, SYR: 30, AFG: 35, MMR: 20, HTI: 10, SOM: 20, LBY: 25, MLI: 30, BFA: 30,
  NER: 35, COD: 30, CAF: 25, LBN: 30, UKR: 55, PSE: 15, VEN: 35, IRN: 40, PAK: 45, NGA: 45, ETH: 35,
  BOL: 45, CUB: 40, ISR: 50, IRQ: 45, ERI: 50, TCD: 35, GIN: 40, MOZ: 40, CMR: 45, NIC: 45, BGD: 45,
};
const AGGRESSION: Record<string, number> = {
  RUS: 0.9, PRK: 0.8, IRN: 0.7, CHN: 0.45, ISR: 0.6, AZE: 0.6, ERI: 0.6, RWA: 0.6, VEN: 0.5, TUR: 0.45,
  USA: 0.35, SAU: 0.4, ARE: 0.35, PAK: 0.5, IND: 0.3, ETH: 0.5, MAR: 0.3, DZA: 0.35, EGY: 0.3,
};
const DEFICIT: Record<string, number> = {
  USA: 6, FRA: 5, GBR: 4.5, JPN: 3, CHN: 6, ITA: 3, BRA: 7, IND: 7.5, UKR: 18, RUS: 2.5, ISR: 5,
  SAU: 3, ARE: -3, KWT: -2, QAT: -3, NOR: -10, DEU: 2.5, CAN: 2, AUS: 1.5, KOR: 1, MEX: 4, ARG: 0,
  TUR: 3, POL: 6, ESP: 3, ZAF: 6, EGY: 7, PAK: 6, ROU: 8, BEL: 4.5, SGP: -1, CHE: 0, TWN: 0,
};
const YIELD: Record<string, number> = { JPN: 0.4, CHE: 0.5, DEU: 2.4, USA: 3.3, GBR: 3.9, FRA: 2.8, ITA: 3.0, CHN: 1.8, TWN: 1.4, SGP: 2.5 };
const TREASURY: Record<string, number> = {
  NOR: 3.6, KWT: 3.5, QAT: 1.5, ARE: 2.0, SAU: 0.8, SGP: 1.2, BRN: 1.0, CHN: 0.15, RUS: 0.12,
  OMN: 0.4, BHR: 0.05, LBY: 0.8, AZE: 0.6, KAZ: 0.3, CHE: 0.2, AUS: 0.1, NZL: 0.1, TLS: 3.0,
};
const TERM: Record<string, number> = { USA: 48, GBR: 60, FRA: 60, DEU: 48, IND: 60, JPN: 48, BRA: 48, CAN: 48, AUS: 36, KOR: 60, ITA: 60, ESP: 48, MEX: 72, IDN: 60, TUR: 60, POL: 48, ISR: 48, UKR: 60, NZL: 36 };
const NEXT_ELECTION: Record<string, number> = { USA: 34, GBR: 43, FRA: 15, DEU: 38, IND: 40, JPN: 33, BRA: 9, CAN: 45, AUS: 28, KOR: 53, ITA: 20, ESP: 19, MEX: 53, IDN: 37, TUR: 28, POL: 21, ISR: 9, UKR: 24, NZL: 10 };

const SANCTIONED: [string, string][] = [];
const add = (froms: string, to: string) => froms.split(' ').forEach((f) => SANCTIONED.push([f, to]));
const EU = 'AUT BEL BGR HRV CYP CZE DNK EST FIN FRA DEU GRC HUN IRL ITA LVA LTU LUX MLT NLD POL PRT ROU SVK SVN ESP SWE';
add(`USA CAN GBR NOR CHE JPN KOR AUS NZL TWN SGP ISL UKR ${EU}`, 'RUS');
add(`USA GBR CAN AUS ${EU}`, 'IRN');
add(`USA JPN KOR GBR AUS ${EU}`, 'PRK');
add(`USA CAN GBR UKR ${EU}`, 'BLR');
add('USA', 'VEN'); add('USA', 'CUB'); add('USA', 'NIC'); add(`USA GBR ${EU}`, 'MMR');

const EU_FTA = 'JPN KOR CAN MEX CHL VNM SGP NZL CHE NOR GBR TUR ISR MAR EGY TUN ZAF UKR';
const FTAS: [string, string][] = [
  ['USA', 'KOR'], ['USA', 'AUS'], ['USA', 'ISR'], ['USA', 'SGP'], ['USA', 'CHL'], ['USA', 'COL'], ['USA', 'PER'],
  ['JPN', 'AUS'], ['CHN', 'AUS'], ['CHN', 'KOR'], ['CHN', 'PAK'], ['CHN', 'CHL'], ['CHN', 'NZL'], ['GBR', 'AUS'],
  ['GBR', 'NZL'], ['GBR', 'JPN'], ['IND', 'ARE'], ['IND', 'AUS'], ['KOR', 'AUS'], ['CAN', 'KOR'], ['GBR', 'IND'],
  ['RUS', 'BLR'], ['RUS', 'KAZ'], ['RUS', 'ARM'], ['RUS', 'KGZ'], ['CHN', 'SGP'], ['JPN', 'VNM'], ['AUS', 'NZL'],
];

export function newGame(playerIso3: string, seed = Date.now() % 2147483647): GameState {
  const rng = new Rng(seed);
  const idx = new Map(COUNTRY_DEFS.map((d, i) => [d.iso3, i]));
  const I = (iso: string) => { const i = idx.get(iso); if (i === undefined) throw new Error(`Unknown country ${iso}`); return i; };

  const countries: Country[] = COUNTRY_DEFS.map((d, i) => {
    const gdppc = (d.gdp / Math.max(d.pop, 0.0001)) * 1000;
    const rich = gdppc >= 40000, upper = gdppc >= 15000, middle = gdppc >= 5000;
    const social = d.iso3 === 'USA' ? 20 : rich ? 22 : upper ? 16 : middle ? 11 : 6;
    const infra = rich ? 3 : 2.5;
    const research = rich ? 1.0 : upper ? 0.6 : 0.3;
    const tech = clamp(0.6 + Math.log10(Math.max(gdppc, 500) / 1000) * 0.35, 0.55, 1.4);
    const stability = STABILITY[d.iso3] ?? ({ D: 70, H: 55, A: 60, M: 70 } as const)[d.gov];
    const hasElections = d.gov === 'D' || d.gov === 'H';
    const term = TERM[d.iso3] ?? (d.gov === 'D' ? 48 : 60);
    const c: Country = {
      id: i, iso3: d.iso3, iso2: d.iso2, name: d.name, capital: d.capital, region: d.region, gov: d.gov,
      alive: true, owner: i, pop: d.pop,
      popGrowth: POP_GROWTH[d.iso3] ?? POP_GROWTH_REGION[d.region] ?? 0.8,
      gdp: d.gdp, trend: d.growth, growth: d.growth,
      debt: (d.gdp * d.debt) / 100,
      treasury: d.gdp * (TREASURY[d.iso3] ?? (d.oil && d.gov === 'M' ? 0.3 : 0.03)),
      tax: 0, baseYield: YIELD[d.iso3] ?? (rich ? 3.2 : upper ? 4.5 : middle ? 6 : 7.5),
      spend: { mil: d.mil, social, infra, research },
      base: { tax: 0, social, infra, research, mil: d.mil },
      equip: d.gdp * (d.mil / 100) * 10,
      troops: d.troops, baseTroops: d.troops,
      tech, startTech: tech, nukes: d.nukes, oil: d.oil,
      approval: i === I(playerIso3) ? 55 : Math.round(rng.range(38, 64)),
      stability, stabBias: stability - ({ D: 70, H: 55, A: 60, M: 70 } as const)[d.gov],
      inflation: INFLATION[d.iso3] ?? 3,
      baseInflation: Math.min(INFLATION[d.iso3] ?? 3, 6),
      unemployment: UNEMPLOYMENT[d.iso3] ?? 6,
      naturalUnemp: UNEMPLOYMENT[d.iso3] ?? 6,
      nextElection: hasElections ? (NEXT_ELECTION[d.iso3] ?? rng.int(4, term)) : -1,
      term,
      shock: 0, mood: 0, weariness: 0,
      aggression: AGGRESSION[d.iso3] ?? ({ D: 0.12, H: 0.3, A: 0.45, M: 0.3 } as const)[d.gov],
      startTrade: 0, startSanction: 0, startWarDrag: 0,
      policies: {}, nukeProgress: 0,
    };
    return c;
  });

  const P = countries[I(playerIso3)];
  if (P.nextElection >= 0 && NEXT_ELECTION[P.iso3] === undefined) P.nextElection = Math.max(P.nextElection, 18);
  const n = countries.length;
  const s: GameState = {
    version: 1, month: 0, seed: rng.seed, player: I(playerIso3), countries,
    rel: new Array(n * n).fill(0), baseRel: new Array(n * n).fill(0),
    blocs: BLOC_DEFS.map((b) => ({ id: b.id, members: b.members.map(I) })),
    pacts: {}, trade: {}, sanctions: {}, wars: [], nextWarId: 1, news: [], dp: 6, events: [],
    history: { gdp: [], approval: [], power: [], stability: [] },
    stats: { warsWon: 0, annexed: 0, deals: 0, elections: 0 },
  };

  for (const [a, b] of DEFENSE_PACTS) s.pacts[pairKey(I(a), I(b))] = 1;
  for (const [a, b] of FTAS) s.trade[pairKey(I(a), I(b))] = 1;
  for (const e of EU.split(' ')) for (const p of EU_FTA.split(' ')) s.trade[pairKey(I(e), I(p))] = 1;
  for (const [f, t] of SANCTIONED) s.sanctions[sanctionKey(I(f), I(t))] = 1;

  // Relations: blocs, region, regime similarity, then known overrides.
  const blocOf = (c: number) => s.blocs.filter((b) => b.members.includes(c)).map((b) => b.id);
  const memberships = countries.map((c) => new Set(blocOf(c.id)));
  const bonus: Record<string, number> = { nato: 30, eu: 25, csto: 30, aes: 35, gcc: 30, brics: 10, sco: 10, asean: 12, arab: 8, au: 5, mercosur: 15, usmca: 15 };
  for (let a = 0; a < n; a++) {
    for (let b = a + 1; b < n; b++) {
      const A = countries[a], B = countries[b];
      let r = 5;
      for (const id of memberships[a]) if (memberships[b].has(id)) r += bonus[id] ?? 5;
      if (A.region === B.region) r += 8;
      const demA = A.gov === 'D', demB = B.gov === 'D';
      if (demA && demB) r += 8;
      if (demA !== demB && (A.gov === 'A' || B.gov === 'A')) r -= 6;
      const westA = memberships[a].has('nato'), westB = memberships[b].has('nato');
      const eastA = memberships[a].has('csto'), eastB = memberships[b].has('csto');
      if ((westA && eastB) || (eastA && westB)) r -= 35;
      if (s.pacts[pairKey(a, b)]) r += 35;
      r += rng.range(-5, 5);
      s.baseRel[a * n + b] = s.baseRel[b * n + a] = clamp(r, -100, 100);
    }
  }
  for (const [a, b, v] of RELATIONS) { const x = I(a), y = I(b); s.baseRel[x * n + y] = s.baseRel[y * n + x] = v; }
  for (const k of Object.keys(s.sanctions)) {
    const [f, t] = k.split('>').map(Number);
    const v = Math.min(s.baseRel[f * n + t], -30);
    s.baseRel[f * n + t] = s.baseRel[t * n + f] = v;
  }
  s.rel = s.baseRel.map((v) => Math.round(v));

  for (const w of STARTING_WARS) {
    s.wars.push({ id: s.nextWarId++, name: `${countries[I(w.attacker)].name}–${countries[I(w.defender)].name} War`, attackers: [I(w.attacker)], defenders: [I(w.defender)], score: w.score, months: w.months, posture: 'balanced' });
  }

  // Taxes are set so each budget starts with a realistic deficit.
  const ts = tradeScores(s), ss = sanctionScores(s);
  for (const c of countries) {
    const sp = c.spend.mil + c.spend.social + c.spend.infra + c.spend.research;
    const interest = (c.debt * interestRate(c)) / c.gdp;
    const deficit = DEFICIT[c.iso3] ?? (c.oil && c.gov === 'M' ? 0 : 2.5);
    c.tax = clamp(Math.round((sp + interest - deficit) * 10) / 10, 4, 60);
    c.base.tax = c.tax;
    c.startTrade = ts[c.id];
    c.startSanction = ss[c.id];
    c.startWarDrag = warDrag(s, c.id);
  }
  return s;
}
