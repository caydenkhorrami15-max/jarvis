export type Gov = 'D' | 'H' | 'A' | 'M';

export interface Spend { mil: number; social: number; infra: number; research: number }

export interface Country {
  id: number;
  iso3: string; iso2: string; name: string; capital: string; region: string; gov: Gov;
  alive: boolean;
  /** Index of the country that controls this land (itself unless annexed). */
  owner: number;
  pop: number;          // millions
  popGrowth: number;    // % per year
  gdp: number;          // USD billions per year
  trend: number;        // underlying growth, % per year
  growth: number;       // last month's annualised growth, %
  debt: number;         // USD billions
  treasury: number;     // USD billions in cash reserves
  tax: number;          // government revenue, % of GDP
  baseYield: number;    // interest rate on government debt before risk premiums, %
  spend: Spend;         // % of GDP
  base: { tax: number; social: number; infra: number; research: number; mil: number };
  equip: number;        // military equipment stock, USD billions
  troops: number;       // thousands
  baseTroops: number;
  tech: number;
  startTech: number;
  nukes: number;
  oil: boolean;
  approval: number;     // 0..100
  stability: number;    // 0..100
  stabBias: number;     // long-run stability offset (fragile or very stable states)
  inflation: number;    // %
  unemployment: number; // %
  naturalUnemp: number;
  baseInflation: number;
  nextElection: number; // month index, -1 if none
  term: number;         // months between elections
  shock: number;        // temporary growth modifier (pts), decays
  mood: number;         // temporary approval modifier (pts), decays
  weariness: number;    // war weariness (approval pts)
  aggression: number;   // AI personality 0..1
  startTrade: number;
  startSanction: number;
  startWarDrag: number;
  policies: Record<string, number>; // policy id -> month enacted
  nukeProgress: number; // 0..100 when running a weapons program
  annexed?: { by: number; gdp: number; pop: number; month: number };
}

export interface War {
  id: number;
  name: string;
  attackers: number[];
  defenders: number[];
  /** -100..100 from the attackers' point of view. */
  score: number;
  months: number;
  /** Player posture: 'offensive' | 'balanced' | 'defensive'. */
  posture: 'offensive' | 'balanced' | 'defensive';
}

export interface Bloc { id: string; members: number[] }

export interface News { month: number; text: string; kind: 'war' | 'peace' | 'diplo' | 'econ' | 'politics' | 'disaster' | 'you' }

export interface EventOption { label: string; hint: string }
export interface PendingEvent {
  id: string;
  title: string;
  text: string;
  /** Country the event is about, if any. */
  other?: number;
  options: EventOption[];
  data?: Record<string, number | string>;
}

export interface GameOver { reason: string; title: string }

export interface GameState {
  version: number;
  month: number;            // 0 = January 2026
  seed: number;
  player: number;
  countries: Country[];
  rel: number[];            // n*n relations, -100..100
  baseRel: number[];        // long-run relations relations drift toward
  blocs: Bloc[];
  pacts: Record<string, 1>;      // "a:b" with a<b
  trade: Record<string, 1>;      // "a:b" with a<b
  sanctions: Record<string, 1>;  // "from>to"
  wars: War[];
  nextWarId: number;
  news: News[];
  dp: number;               // diplomatic points
  events: PendingEvent[];   // waiting for the player
  history: { gdp: number[]; approval: number[]; power: number[]; stability: number[] };
  gameOver?: GameOver;
  stats: { warsWon: number; annexed: number; deals: number; elections: number };
}
