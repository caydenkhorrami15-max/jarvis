import { BLOC_DEFS } from '../data/blocs';
import type { Rng } from './rng';
import type { Country, GameState, PendingEvent, War } from './types';
import { fmtB } from './diplomacy';
import { canAnnex, endWar, joinWar } from './war';
import { addRel, alive, atWar, clamp, defenders, gdpPerCap, getRel, news, pairKey, sanctionKey } from './util';
import { loadWorld } from '../map/geo';

type Fx = (s: GameState, P: Country, ev: PendingEvent, rng: Rng) => string;
interface Opt { label: string; hint: string; fx: Fx }
interface EventDef {
  id: string;
  weight: (s: GameState, P: Country) => number;
  title: string | ((s: GameState, other?: number) => string);
  text: (s: GameState, P: Country, other?: number) => string;
  /** Pick the other country involved, if any. Returning -1 makes the event ineligible. */
  other?: (s: GameState, P: Country, rng: Rng) => number;
  options: (s: GameState, P: Country, other?: number) => Opt[];
}

const money = (P: Country, pct: number) => (P.gdp * pct) / 100;
const spend = (P: Country, pct: number) => {
  const amt = money(P, pct);
  P.treasury -= amt;
  if (P.treasury < 0) { P.debt -= P.treasury; P.treasury = 0; }
  return amt;
};
const approve = (P: Country, x: number) => { P.approval = clamp(P.approval + x * 0.5, 2, 98); P.mood += x; };
const stab = (P: Country, x: number) => { P.stability = clamp(P.stability + x, 1, 99); };
const cost = (P: Country, pct: number) => `costs $${fmtB(money(P, pct))}`;
const quakeRegions = ['SAS', 'EAS', 'SEA', 'ME', 'SA', 'CA', 'OCE', 'CAS'];
const stormRegions = ['CA', 'NA', 'SEA', 'SAS', 'EAS', 'OCE', 'SSA'];
const dryRegions = ['SSA', 'NAF', 'ME', 'SAS', 'CAS', 'OCE', 'SA'];
const democracies = (s: GameState) => alive(s).filter((c) => c.gov === 'D');
const hostile = (s: GameState, P: Country, rng: Rng, max = -40) => {
  const list = alive(s).filter((c) => c.id !== P.id && getRel(s, P.id, c.id) <= max).sort((a, b) => b.gdp - a.gdp).slice(0, 5);
  return list.length ? rng.pick(list).id : -1;
};
const rich = (P: Country) => gdpPerCap(P) > 30000;

const DEFS: EventDef[] = [
  {
    id: 'quake', title: 'Earthquake strikes',
    weight: (_s, P) => (quakeRegions.includes(P.region) ? 1 : 0.25),
    text: (_s, P) => `A powerful earthquake has hit a populated area near ${P.capital}. Thousands are homeless and roads are cut.`,
    options: (_s, P) => [
      { label: 'Full national relief effort', hint: `Approval up, ${cost(P, 0.3)}`, fx: (_s2, p) => { spend(p, 0.3); approve(p, 5); p.shock -= 0.2; return 'Rescue teams reach every town. The nation rallies behind you.'; } },
      { label: 'Targeted relief', hint: `Cheaper, ${cost(P, 0.1)}, some anger`, fx: (_s2, p) => { spend(p, 0.1); approve(p, -2); p.shock -= 0.5; return 'Aid reaches the worst-hit areas, but critics call it too little.'; } },
      { label: 'Appeal for international aid', hint: 'Friends help, pride suffers', fx: (s2, p) => { p.treasury += money(p, 0.1); approve(p, -2); p.shock -= 0.3; topFriends(s2, p, 3).forEach((f) => addRel(s2, p.id, f, 5)); return 'Foreign rescue teams arrive. Your friends abroad feel closer.'; } },
    ],
  },
  {
    id: 'storm', title: 'Devastating storm',
    weight: (_s, P) => (stormRegions.includes(P.region) ? 1 : 0.2),
    text: (_s, P) => `A massive storm has flooded coastal districts of ${P.name}. Power is out for millions.`,
    options: (_s, P) => [
      { label: 'Rebuild stronger', hint: `Growth later, ${cost(P, 0.4)}`, fx: (_s2, p) => { spend(p, 0.4); p.spend.infra += 0.1; approve(p, 3); return 'Reconstruction begins with flood defenses built in.'; } },
      { label: 'Emergency repairs only', hint: `${cost(P, 0.1)}, growth hit`, fx: (_s2, p) => { spend(p, 0.1); p.shock -= 0.6; approve(p, -1); return 'The lights come back on, but the damage lingers.'; } },
    ],
  },
  {
    id: 'drought', title: 'Severe drought',
    weight: (_s, P) => (dryRegions.includes(P.region) ? 0.8 : 0.15),
    text: () => 'Rivers are low and harvests are failing. Food prices are climbing fast.',
    options: (_s, P) => [
      { label: 'Import grain', hint: `${cost(P, 0.2)}, calms prices`, fx: (_s2, p) => { spend(p, 0.2); approve(p, 2); return 'Grain ships arrive and bread prices steady.'; } },
      { label: 'Ration water', hint: 'Free, but unpopular', fx: (_s2, p) => { approve(p, -4); stab(p, -2); p.inflation += 1.5; return 'Rationing holds, but tempers flare.'; } },
    ],
  },
  {
    id: 'recession', title: 'Recession warning',
    weight: (_s, P) => (P.growth < P.trend ? 1 : 0.4),
    text: () => 'Your central bank warns that factory orders are collapsing and a recession is coming.',
    options: (_s, P) => [
      { label: 'Stimulus package', hint: `Growth up, ${cost(P, 1.5)}`, fx: (_s2, p) => { spend(p, 1.5); p.shock += 1.6; approve(p, 2); return 'Billions flow into the economy. Markets cheer.'; } },
      { label: 'Tighten the belt', hint: 'Saves money, hurts growth and approval', fx: (_s2, p) => { p.treasury += money(p, 0.5); p.shock -= 0.8; approve(p, -3); return 'Spending is frozen. Economists are divided.'; } },
      { label: 'Wait it out', hint: 'Bigger growth hit', fx: (_s2, p) => { p.shock -= 1.5; return 'The downturn bites.'; } },
    ],
  },
  {
    id: 'techboom', title: 'Tech startup boom',
    weight: (_s, P) => (P.spend.research >= P.base.research ? 0.8 : 0.3),
    text: (_s, P) => `Young companies in ${P.capital} are attracting record investment.`,
    options: (_s, P) => [
      { label: 'Fund the startups', hint: `Growth and technology up, ${cost(P, 0.2)}`, fx: (_s2, p) => { spend(p, 0.2); p.shock += 0.9; p.tech += 0.02; return 'Your innovation fund backs a wave of new firms.'; } },
      { label: 'Let the market lead', hint: 'Smaller boost, free', fx: (_s2, p) => { p.shock += 0.4; return 'Private money keeps the boom going.'; } },
    ],
  },
  {
    id: 'aiboom', title: 'AI data-center rush',
    weight: (_s, P) => (P.tech > 1.0 ? 0.6 : 0.1),
    text: () => 'Global tech firms want to build giant AI data centers in your country. They need land, power and tax breaks.',
    options: (_s, P) => [
      { label: 'Roll out the red carpet', hint: `Growth and tech up, ${cost(P, 0.3)}`, fx: (_s2, p) => { spend(p, 0.3); p.shock += 0.8; p.tech += 0.03; approve(p, -1); return 'Construction begins. Locals grumble about power bills.'; } },
      { label: 'Regulate first', hint: 'Safer, slower', fx: (_s2, p) => { approve(p, 1); p.shock += 0.2; return 'You set rules before the cranes arrive.'; } },
    ],
  },
  {
    id: 'protests', title: 'Mass protests',
    weight: (_s, P) => (P.approval < 45 ? 1.6 : 0.2),
    text: (_s, P) => `Hundreds of thousands are marching in ${P.capital} over the cost of living.`,
    options: () => [
      { label: 'Make concessions', hint: 'Raise social spending by 1% of GDP', fx: (_s2, p) => { p.spend.social += 1; approve(p, 6); return 'You announce new support for families. Crowds disperse.'; } },
      { label: 'Crack down', hint: 'Order restored, democracies object', fx: (s2, p) => { stab(p, 6); approve(p, -7); democracies(s2).forEach((d) => d.id !== p.id && addRel(s2, p.id, d.id, -4)); return 'Riot police clear the squares. Western capitals condemn the violence.'; } },
      { label: 'Ignore them', hint: 'Stability falls', fx: (_s2, p) => { stab(p, -6); approve(p, -2); return 'The protests drag on for weeks.'; } },
    ],
  },
  {
    id: 'scandal', title: 'Corruption scandal',
    weight: () => 0.7,
    text: () => 'Leaked documents show a senior minister took bribes from a construction company.',
    options: () => [
      { label: 'Fire the minister', hint: 'Small approval gain', fx: (_s, p) => { approve(p, 2); stab(p, -2); return 'The minister resigns. Your swift action is praised.'; } },
      { label: 'Cover it up', hint: 'Gamble', fx: (_s, p, _e, r) => { if (r.chance(0.5)) return 'The story fades from the news.'; approve(p, -9); stab(p, -3); return 'The cover-up leaks too. Outrage erupts.'; } },
      { label: 'Launch an independent inquiry', hint: 'Slow but trusted', fx: (_s, p) => { approve(p, 3); stab(p, -1); return 'An inquiry is set up. Trust in government edges up.'; } },
    ],
  },
  {
    id: 'oil', title: 'Oil price shock',
    weight: () => 0.6,
    text: (_s, P) => P.oil ? 'Oil prices have jumped 40%. Export earnings are soaring.' : 'Oil prices have jumped 40%. Fuel and transport costs are surging.',
    options: (_s, P) => P.oil ? [
      { label: 'Save it in a wealth fund', hint: 'Treasury +1.5% of GDP', fx: (_s2, p) => { p.treasury += money(p, 1.5); return 'The windfall is saved for the future.'; } },
      { label: 'Share it with the people', hint: 'Approval up', fx: (_s2, p) => { p.treasury += money(p, 0.4); approve(p, 6); p.shock += 0.4; return 'Bonus payments go out to every household.'; } },
    ] : [
      { label: 'Subsidize fuel', hint: `${cost(P, 0.4)}, protects households`, fx: (_s2, p) => { spend(p, 0.4); approve(p, 2); return 'Pump prices are capped.'; } },
      { label: 'Let prices rise', hint: 'Growth and approval fall', fx: (_s2, p) => { p.shock -= 0.7; p.inflation += 1.5; approve(p, -4); return 'Commuters are furious at the pumps.'; } },
    ],
  },
  {
    id: 'pandemic', title: 'New virus outbreak',
    weight: () => 0.25,
    text: () => 'A dangerous new respiratory virus is spreading through your cities.',
    options: () => [
      { label: 'Strict lockdown', hint: 'Big growth hit, saves lives', fx: (_s, p) => { p.shock -= 2.5; stab(p, 2); approve(p, -2); return 'Streets fall silent. Cases drop within weeks.'; } },
      { label: 'Targeted measures', hint: 'Balanced', fx: (_s, p) => { p.shock -= 1.0; approve(p, -2); return 'Masks and testing slow the spread.'; } },
      { label: 'Stay open', hint: 'Economy protected, deaths rise', fx: (_s, p) => { p.shock -= 0.3; approve(p, -7); p.pop *= 0.999; return 'Hospitals are overwhelmed. Public anger grows.'; } },
    ],
  },
  {
    id: 'cyber', title: 'Cyberattack',
    weight: (s, P) => (alive(s).some((c) => getRel(s, P.id, c.id) <= -40) ? 0.8 : 0),
    other: (s, P, rng) => hostile(s, P, rng),
    text: (s, P, o) => `Hackers linked to ${s.countries[o!].name} have shut down banks and hospitals across ${P.name}.`,
    options: (s, P, o) => [
      { label: 'Hack back', hint: `Relations with ${s.countries[o!].name} worsen`, fx: (s2, p, e) => { addRel(s2, p.id, e.other!, -15); approve(p, 2); return 'Your cyber command strikes their power grid.'; } },
      { label: 'Harden defenses', hint: `${cost(P, 0.05)}`, fx: (_s2, p) => { spend(p, 0.05); return 'You invest in cyber defense.'; } },
      { label: 'Expose them publicly', hint: 'Democracies rally to you', fx: (s2, p, e) => { addRel(s2, p.id, e.other!, -8); democracies(s2).slice(0, 25).forEach((d) => d.id !== p.id && addRel(s2, p.id, d.id, 2)); return 'You publish the evidence. Allies stand with you.'; } },
    ],
  },
  {
    id: 'refugees', title: 'Refugee crisis',
    weight: (s, P) => (warNeighbor(s, P) >= 0 ? 1.2 : 0),
    other: (s, P) => warNeighbor(s, P),
    text: (s, _P, o) => `Fighting in ${s.countries[o!].name} has sent hundreds of thousands of refugees toward your border.`,
    options: (s, _P, o) => [
      { label: 'Open the border', hint: `Relations with ${s.countries[o!].name} up, approval down`, fx: (s2, p, e) => { p.pop += 0.2; approve(p, -3); addRel(s2, p.id, e.other!, 10); democracies(s2).slice(0, 20).forEach((d) => addRel(s2, p.id, d.id, 1)); return 'Camps are set up. The world praises your compassion.'; } },
      { label: 'Close the border', hint: 'Popular at home', fx: (s2, p, e) => { approve(p, 2); addRel(s2, p.id, e.other!, -5); return 'Troops seal the border.'; } },
    ],
  },
  {
    id: 'border', title: 'Border incident',
    weight: (s, P) => (hostileNeighbor(s, P) >= 0 ? 0.9 : 0),
    other: (s, P) => hostileNeighbor(s, P),
    text: (s, _P, o) => `Soldiers from ${s.countries[o!].name} crossed the border and exchanged fire with your patrol.`,
    options: (s, P, o) => [
      { label: 'Reinforce the border', hint: `${cost(P, 0.05)}, military up`, fx: (s2, p, e) => { spend(p, 0.05); p.equip *= 1.01; addRel(s2, p.id, e.other!, -5); return 'Armored units move to the frontier.'; } },
      { label: 'Seek talks', hint: `Relations with ${s.countries[o!].name} up`, fx: (s2, p, e) => { addRel(s2, p.id, e.other!, 8); approve(p, -1); return 'Commanders meet and agree to a hotline.'; } },
      { label: 'Fire warning shots', hint: 'Popular, dangerous', fx: (s2, p, e) => { addRel(s2, p.id, e.other!, -20); approve(p, 3); return 'Artillery booms along the border. Tensions soar.'; } },
    ],
  },
  {
    id: 'investment', title: 'Foreign investment offer',
    weight: (s, P) => (friendlyGiant(s, P) >= 0 ? 0.8 : 0),
    other: (s, P, rng) => friendlyGiant(s, P, rng),
    text: (s, _P, o) => `${s.countries[o!].name} offers to build ports, railways and factories in your country.`,
    options: (s, _P, o) => [
      { label: 'Accept the deal', hint: `Growth up, closer to ${s.countries[o!].name}, its rivals frown`, fx: (s2, p, e) => { p.shock += 1.0; addRel(s2, p.id, e.other!, 8); alive(s2).filter((c) => getRel(s2, c.id, e.other!) < -40).forEach((c) => addRel(s2, p.id, c.id, -5)); return 'Ground is broken on the first projects.'; } },
      { label: 'Decline politely', hint: 'Nothing changes', fx: () => 'You keep your options open.' },
    ],
  },
  {
    id: 'sports', title: 'Historic sporting victory',
    weight: () => 0.5,
    text: (_s, P) => `${P.name}'s national team has won a major international championship!`,
    options: () => [
      { label: 'Declare a national holiday', hint: 'Big approval boost, small growth cost', fx: (_s, p) => { approve(p, 7); p.shock -= 0.1; return 'The whole country celebrates.'; } },
      { label: 'Host the team at the palace', hint: 'Approval up', fx: (_s, p) => { approve(p, 3); return 'You pose for photos with the trophy.'; } },
    ],
  },
  {
    id: 'strike', title: 'General strike',
    weight: (_s, P) => (P.inflation > 5 ? 1 : 0.35),
    text: () => 'Unions have called a general strike demanding higher wages. Ports and railways are at a standstill.',
    options: () => [
      { label: 'Meet their demands', hint: 'Approval up, inflation up', fx: (_s, p) => { approve(p, 3); p.inflation += 1; p.shock -= 0.3; return 'Workers return with a raise.'; } },
      { label: 'Hold firm', hint: 'Growth and approval fall', fx: (_s, p) => { approve(p, -3); p.shock -= 0.8; return 'The strike drags on for two weeks before collapsing.'; } },
    ],
  },
  {
    id: 'currency', title: 'Currency crisis',
    weight: (_s, P) => ((P.debt / P.gdp > 1.0 && !rich(P)) || P.inflation > 20 ? 1.2 : 0),
    text: () => 'Investors are dumping your currency and bonds. The central bank is running out of reserves.',
    options: (_s, P) => [
      { label: 'Request an IMF bailout', hint: 'Cash now, austerity hurts', fx: (_s2, p) => { p.treasury += money(p, 4); p.spend.social = Math.max(0, p.spend.social - 1); approve(p, -5); return 'The IMF lends billions in return for spending cuts.'; } },
      { label: 'Print money', hint: 'Inflation soars', fx: (_s2, p) => { p.inflation += 15; approve(p, -2); return 'Presses run day and night.'; } },
      { label: 'Default on the debt', hint: `Debt cut by 40%, ${P.name}'s reputation collapses`, fx: (s2, p) => { p.debt *= 0.6; p.shock -= 3; alive(s2).filter(rich).forEach((c) => addRel(s2, p.id, c.id, -8)); return 'You stop paying foreign creditors. Markets panic.'; } },
    ],
  },
  {
    id: 'spy', title: 'Spy ring uncovered',
    weight: (s, P) => (alive(s).some((c) => getRel(s, P.id, c.id) <= -20) ? 0.6 : 0),
    other: (s, P, rng) => hostile(s, P, rng, -20),
    text: (s, _P, o) => `Counter-intelligence has arrested agents working for ${s.countries[o!].name} inside your defense ministry.`,
    options: (s, _P, o) => [
      { label: 'Expel their diplomats', hint: `Relations with ${s.countries[o!].name} -12`, fx: (s2, p, e) => { addRel(s2, p.id, e.other!, -12); approve(p, 2); return 'Twenty diplomats are given 48 hours to leave.'; } },
      { label: 'Quiet prisoner swap', hint: 'Keeps things calm', fx: (s2, p, e) => { addRel(s2, p.id, e.other!, 3); return 'A swap is arranged on a bridge at dawn.'; } },
      { label: 'Televised trial', hint: 'Popular at home, relations -20', fx: (s2, p, e) => { addRel(s2, p.id, e.other!, -20); approve(p, 4); return 'The nation watches the trial live.'; } },
    ],
  },
  {
    id: 'climate', title: 'World climate summit',
    weight: () => 0.45,
    text: () => 'World leaders gather for a climate summit. You are asked to commit to cutting emissions.',
    options: () => [
      { label: 'Sign an ambitious pledge', hint: 'Europe pleased, small growth cost', fx: (s2, p) => { p.shock -= 0.2; approve(p, 1); euMembers(s2).forEach((m) => addRel(s2, p.id, m, 4)); return 'Your speech gets a standing ovation.'; } },
      { label: 'Sign a modest pledge', hint: 'No change', fx: () => 'You sign the communique.' },
      { label: 'Walk out', hint: 'Europe annoyed', fx: (s2, p) => { euMembers(s2).forEach((m) => addRel(s2, p.id, m, -4)); approve(p, -1); return 'You leave early. Activists protest outside your embassy.'; } },
    ],
  },
  {
    id: 'space', title: 'Space program proposal',
    weight: (_s, P) => (P.gdp > 800 || P.tech > 1.1 ? 0.4 : 0),
    text: () => 'Your space agency proposes a crewed mission to the Moon.',
    options: (_s, P) => [
      { label: 'Fund the mission', hint: `${cost(P, 0.2)}, pride and technology`, fx: (_s2, p) => { spend(p, 0.2); approve(p, 4); p.tech += 0.015; return 'Engineers begin work on a new rocket.'; } },
      { label: 'Too expensive', hint: 'No change', fx: () => 'The proposal is shelved.' },
    ],
  },
  {
    id: 'coupplot', title: 'Coup plot uncovered',
    weight: (_s, P) => (P.gov !== 'D' && P.stability < 55 ? 1 : 0),
    text: () => 'Intelligence reports that a group of generals is plotting to overthrow you.',
    options: (_s, P) => [
      { label: 'Purge the officers', hint: 'Safer, army weakened', fx: (_s2, p) => { stab(p, 7); p.equip *= 0.95; p.troops *= 0.95; return 'Dozens of officers are arrested at dawn.'; } },
      { label: 'Buy their loyalty', hint: `${cost(P, 0.2)}`, fx: (_s2, p) => { spend(p, 0.2); stab(p, 4); return 'Generous promotions all round.'; } },
      { label: 'Dismiss the rumors', hint: 'Risky', fx: (_s2, p) => { stab(p, -8); return 'You carry on as normal. The generals keep meeting.'; } },
    ],
  },
  {
    id: 'separatists', title: 'Separatist movement',
    weight: (_s, P) => (P.pop > 20 ? 0.35 : 0.1),
    text: () => 'A separatist movement in one of your provinces demands independence.',
    options: () => [
      { label: 'Grant more autonomy', hint: 'Calms things down', fx: (_s, p) => { stab(p, 4); approve(p, -1); return 'A new regional parliament is promised.'; } },
      { label: 'Send in troops', hint: 'Order now, resentment later', fx: (_s, p) => { stab(p, 2); approve(p, -3); p.weariness += 2; return 'Soldiers patrol the provincial capital.'; } },
      { label: 'Hold a referendum', hint: 'Gamble', fx: (_s, p, _e, r) => { if (r.chance(0.6)) { stab(p, 8); approve(p, 3); return 'The province votes to stay. Crisis over.'; } stab(p, -10); approve(p, -5); return 'The vote is close and the result is disputed. Unrest grows.'; } },
    ],
  },
  {
    id: 'harvest', title: 'Bumper harvest',
    weight: () => 0.5,
    text: () => 'Perfect weather has produced the biggest harvest in a decade.',
    options: (_s, P) => [
      { label: 'Export the surplus', hint: `Earn $${fmtB(money(P, 0.15))}`, fx: (_s2, p) => { p.treasury += money(p, 0.15); p.shock += 0.3; return 'Grain ships sail for hungry markets.'; } },
      { label: 'Build national reserves', hint: 'Stability up', fx: (_s2, p) => { stab(p, 2); p.inflation -= 0.5; return 'Silos are filled to the brim.'; } },
    ],
  },
  {
    id: 'housing', title: 'Housing crisis',
    weight: (_s, P) => (rich(P) ? 0.6 : 0.15),
    text: () => 'Rents have doubled in five years. Young people say they will never own a home.',
    options: (_s, P) => [
      { label: 'Build public housing', hint: `${cost(P, 0.3)}, approval up`, fx: (_s2, p) => { spend(p, 0.3); approve(p, 4); p.spend.infra += 0.1; return 'A million new homes are promised.'; } },
      { label: 'Cut red tape', hint: 'Small growth boost', fx: (_s2, p) => { p.shock += 0.3; approve(p, 1); return 'Planning rules are loosened.'; } },
      { label: 'Do nothing', hint: 'Approval falls', fx: (_s2, p) => { approve(p, -3); return 'The crisis deepens.'; } },
    ],
  },
  {
    id: 'arms', title: 'Arms deal offered',
    weight: (s, P) => (friendlyArmsSeller(s, P) >= 0 ? 0.5 : 0),
    other: (s, P) => friendlyArmsSeller(s, P),
    text: (s, _P, o) => `${s.countries[o!].name} offers you a package of modern fighter jets and air defenses.`,
    options: (s, P, o) => [
      { label: 'Buy the weapons', hint: `${cost(P, 0.3)}, military up, closer to ${s.countries[o!].name}`, fx: (s2, p, e) => { const a = spend(p, 0.3); p.equip += a * 1.5; addRel(s2, p.id, e.other!, 6); s2.countries[e.other!].treasury += a; return 'The first jets arrive within months.'; } },
      { label: 'Decline', hint: 'No change', fx: () => 'You thank them for the offer.' },
    ],
  },
  {
    id: 'sanctionsbite', title: 'Sanctions are biting',
    weight: (s, P) => (Object.keys(s.sanctions).filter((k) => k.endsWith(`>${P.id}`)).length >= 3 ? 1 : 0),
    text: () => 'Shortages of medicine and spare parts are spreading because of foreign sanctions.',
    options: () => [
      { label: 'Seek new partners', hint: 'Relations up with countries not sanctioning you', fx: (s2, p) => { const partners = alive(s2).filter((c) => c.id !== p.id && !s2.sanctions[sanctionKey(c.id, p.id)]).sort((a, b) => b.gdp - a.gdp).slice(0, 4); partners.forEach((c) => addRel(s2, p.id, c.id, 6)); return `You court ${partners.map((c) => c.name).join(', ')}.`; } },
      { label: 'Offer concessions', hint: 'May end some sanctions, looks weak', fx: (s2, p, _e, r) => { approve(p, -3); const keys = Object.keys(s2.sanctions).filter((k) => k.endsWith(`>${p.id}`)); let lifted = 0; for (const k of keys) if (r.chance(0.35)) { delete s2.sanctions[k]; lifted++; } return lifted ? `${lifted} countr${lifted === 1 ? 'y lifts its' : 'ies lift their'} sanctions.` : 'Nobody budges.'; } },
    ],
  },
  {
    id: 'braindrain', title: 'Brain drain',
    weight: (_s, P) => (!rich(P) ? 0.4 : 0),
    text: () => 'Your best doctors and engineers are leaving for jobs abroad.',
    options: () => [
      { label: 'Fund universities and labs', hint: 'Research budget +0.3% of GDP', fx: (_s2, p) => { p.spend.research += 0.3; return 'New research grants are announced.'; } },
      { label: 'Accept it', hint: 'Small growth hit', fx: (_s2, p) => { p.shock -= 0.3; return 'Remittances from abroad soften the blow.'; } },
    ],
  },
];

function topFriends(s: GameState, P: Country, k: number) {
  return alive(s).filter((c) => c.id !== P.id).sort((a, b) => getRel(s, P.id, b.id) - getRel(s, P.id, a.id)).slice(0, k).map((c) => c.id);
}
function warNeighbor(s: GameState, P: Country) {
  const adj = loadWorld().adj[P.id];
  const w = s.wars.find((w) => !w.attackers.includes(P.id) && !w.defenders.includes(P.id) && adj.includes(w.defenders[0]));
  return w ? w.defenders[0] : -1;
}
function hostileNeighbor(s: GameState, P: Country) {
  const adj = loadWorld().adj[P.id].filter((i) => s.countries[i].alive && getRel(s, P.id, i) <= -30 && !atWar(s, P.id, i));
  return adj.length ? adj[0] : -1;
}
function friendlyGiant(s: GameState, P: Country, rng?: Rng) {
  const list = alive(s).filter((c) => c.id !== P.id && c.gdp > 1500 && c.gdp > P.gdp * 2 && getRel(s, P.id, c.id) >= 30);
  return list.length ? (rng ? rng.pick(list) : list[0]).id : -1;
}
function friendlyArmsSeller(s: GameState, P: Country) {
  const sellers = ['USA', 'RUS', 'FRA', 'CHN', 'DEU', 'GBR', 'KOR', 'ISR', 'TUR'];
  const list = alive(s).filter((c) => sellers.includes(c.iso3) && c.id !== P.id && getRel(s, P.id, c.id) >= 25);
  return list.length ? list[0].id : -1;
}
function euMembers(s: GameState) {
  return s.blocs.find((b) => b.id === 'eu')!.members;
}

/* ------------- Random events ------------- */

export function rollRandomEvent(s: GameState, rng: Rng): PendingEvent | null {
  const P = s.countries[s.player];
  const recent = new Set(s.events.map((e) => e.id));
  const def = rng.weighted(DEFS.filter((d) => !recent.has(d.id)), (d) => d.weight(s, P));
  if (!def) return null;
  let other: number | undefined;
  if (def.other) { other = def.other(s, P, rng); if (other < 0) return null; }
  const opts = def.options(s, P, other);
  return {
    id: def.id,
    title: typeof def.title === 'string' ? def.title : def.title(s, other),
    text: def.text(s, P, other),
    other,
    options: opts.map((o) => ({ label: o.label, hint: o.hint })),
  };
}

/* ------------- Events about other countries and wars ------------- */

export function tradeOffer(s: GameState, from: number): PendingEvent {
  const F = s.countries[from];
  return { id: 'trade_offer', title: 'Trade deal proposed', other: from, text: `${F.name} proposes a free-trade agreement with you.`, options: [{ label: 'Sign the deal', hint: 'Both economies grow faster' }, { label: 'Decline', hint: 'Relations -3' }] };
}
export function pactOffer(s: GameState, from: number): PendingEvent {
  const F = s.countries[from];
  return { id: 'pact_offer', title: 'Alliance proposed', other: from, text: `${F.name} proposes a mutual defense pact. You would be expected to defend each other if attacked.`, options: [{ label: 'Form the alliance', hint: 'You may be drawn into its wars' }, { label: 'Decline', hint: 'Relations -5' }] };
}
export function callToArms(s: GameState, w: War): PendingEvent {
  const ally = w.defenders[0], foe = w.attackers[0];
  return { id: 'call_to_arms', title: 'Your ally is under attack', other: ally, data: { war: w.id }, text: `${s.countries[foe].name} has attacked ${s.countries[ally].name}. Your treaty obliges you to come to its defense.`, options: [{ label: 'Honor the alliance', hint: `Join the war against ${s.countries[foe].name}` }, { label: 'Stay out', hint: `${s.countries[ally].name} and your other allies will not forget` }] };
}
export function warDeclaredOnYou(s: GameState, w: War): PendingEvent {
  const foe = w.attackers[0];
  const allies = w.defenders.filter((d) => d !== s.player).map((d) => s.countries[d].name);
  const theirs = w.attackers.filter((d) => d !== foe).map((d) => s.countries[d].name);
  return { id: 'war_on_you', title: 'War!', other: foe, data: { war: w.id }, text: `${s.countries[foe].name} has declared war on you${theirs.length ? `, joined by ${theirs.join(', ')}` : ''}. ${allies.length ? `${allies.join(', ')} ${allies.length === 1 ? 'is' : 'are'} coming to your defense.` : 'No one has come to your aid yet.'}`, options: [{ label: 'To arms!', hint: 'Manage the war from your country panel' }] };
}
export function peaceOffer(s: GameState, w: War, terms: 'white' | 'surrender'): PendingEvent {
  const enemy = w.attackers.includes(s.player) ? w.defenders[0] : w.attackers[0];
  const E = s.countries[enemy];
  return terms === 'white'
    ? { id: 'peace_white', title: 'Peace offer', other: enemy, data: { war: w.id }, text: `${E.name} offers to end the ${w.name} with no gains for either side.`, options: [{ label: 'Accept peace', hint: 'War ends now' }, { label: 'Fight on', hint: 'The war continues' }] }
    : { id: 'peace_surrender', title: 'Enemy seeks terms', other: enemy, data: { war: w.id }, text: `${E.name} is losing the ${w.name} and offers to pay reparations if you stop.`, options: [{ label: 'Accept reparations', hint: `Receive about $${fmtB(E.gdp * 0.1)}` }, { label: 'Fight on for total victory', hint: 'Keep pushing' }] };
}
export function victoryEvent(s: GameState, w: War): PendingEvent {
  const enemy = w.attackers.includes(s.player) ? w.defenders[0] : w.attackers[0];
  const E = s.countries[enemy];
  const opts = [
    { label: `Annex ${E.name}`, hint: canAnnex(s, s.player, enemy) ? 'Take its land and economy. Unrest and outrage follow.' : E.nukes > 0 ? 'Impossible: nuclear power' : 'Impossible: out of reach' },
    { label: 'Demand reparations', hint: `About $${fmtB(E.gdp * 0.1)} to your treasury` },
    { label: 'Generous peace', hint: 'No gains, better relations' },
  ];
  return { id: 'victory', title: 'Victory!', other: enemy, data: { war: w.id }, text: `${E.name}'s forces have collapsed. The ${w.name} is won. Dictate the terms of peace.`, options: opts };
}
export function infoEvent(title: string, text: string, other?: number): PendingEvent {
  return { id: 'info', title, text, other, options: [{ label: 'Continue', hint: '' }] };
}

/** Apply the player's choice. Returns a short result message. */
export function resolveEvent(s: GameState, ev: PendingEvent, choice: number, rng: Rng): string {
  s.events = s.events.filter((e) => e !== ev);
  const P = s.countries[s.player];
  const war = ev.data?.war !== undefined ? s.wars.find((w) => w.id === ev.data!.war) : undefined;
  const o = ev.other;
  switch (ev.id) {
    case 'info':
    case 'war_on_you':
      return '';
    case 'trade_offer':
      if (choice === 0 && o !== undefined && s.countries[o].alive) { s.trade[pairKey(P.id, o)] = 1; s.stats.deals++; addRel(s, P.id, o, 5); news(s, `You sign a trade agreement with ${s.countries[o].name}.`, 'you'); return 'Trade deal signed.'; }
      if (o !== undefined) addRel(s, P.id, o, -3);
      return 'You decline.';
    case 'pact_offer':
      if (choice === 0 && o !== undefined && s.countries[o].alive) { s.pacts[pairKey(P.id, o)] = 1; addRel(s, P.id, o, 10); news(s, `You sign a defense pact with ${s.countries[o].name}.`, 'you'); return 'Alliance formed.'; }
      if (o !== undefined) addRel(s, P.id, o, -5);
      return 'You decline.';
    case 'call_to_arms':
      if (!war) return 'The war is already over.';
      if (choice === 0) { joinWar(s, war, P.id, 'D'); addRel(s, P.id, war.defenders[0], 15); return 'Your forces mobilize.'; }
      addRel(s, P.id, war.defenders[0], -35);
      defenders(s, P.id, BLOC_DEFS).forEach((d) => addRel(s, P.id, d, -8));
      return 'You stay out. Your allies are bitter.';
    case 'peace_white':
      if (!war) return 'The war is already over.';
      if (choice === 0) { endWar(s, war, null, 'white'); return 'Peace is signed.'; }
      return 'The fighting continues.';
    case 'peace_surrender':
      if (!war) return 'The war is already over.';
      if (choice === 0) { endWar(s, war, war.attackers.includes(P.id) ? 'A' : 'D', 'reparations'); return 'Reparations accepted. The war is over.'; }
      return 'You press on.';
    case 'victory': {
      if (!war) return 'The war is already over.';
      const side = war.attackers.includes(P.id) ? 'A' : 'D';
      if (choice === 0 && o !== undefined && canAnnex(s, P.id, o)) { endWar(s, war, side, 'annex'); return `${s.countries[o].name} is now part of ${P.name}.`; }
      if (choice === 2) { endWar(s, war, null, 'white'); if (o !== undefined) addRel(s, P.id, o, 25); approve(P, -2); return 'A generous peace. The world takes note.'; }
      endWar(s, war, side, 'reparations');
      return 'Reparations will flow into your treasury.';
    }
  }
  const def = DEFS.find((d) => d.id === ev.id);
  if (!def) return '';
  const opts = def.options(s, P, o);
  const opt = opts[clamp(choice, 0, opts.length - 1)];
  return opt.fx(s, P, ev, rng);
}
