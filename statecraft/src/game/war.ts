import { BLOC_DEFS } from '../data/blocs';
import type { Rng } from './rng';
import type { GameState, War } from './types';
import { addRel, canReach, clamp, defenders, getRel, news, power, sideOf, warsOf } from './util';

const name = (s: GameState, i: number) => s.countries[i].name;

/** Who would fight if attacker declared war on target (AI decisions only; the player is asked separately). */
export function predictCoalitions(s: GameState, attacker: number, target: number) {
  const defs = defenders(s, target, BLOC_DEFS).filter((d) => d !== attacker && !obligedTo(s, d, attacker));
  const willDefend = defs.filter((d) => d === s.player || getRel(s, d, attacker) < 40);
  const atkAllies = defenders(s, attacker, BLOC_DEFS).filter((a) => a !== target && a !== s.player && !obligedTo(s, a, target)
    && getRel(s, a, target) < -40 && getRel(s, a, attacker) > 50);
  return { willDefend, atkAllies };
}

function obligedTo(s: GameState, a: number, b: number) {
  return defenders(s, b, BLOC_DEFS).includes(a);
}

export function sidePower(s: GameState, w: War, side: 'A' | 'D'): number {
  const list = side === 'A' ? w.attackers : w.defenders;
  const enemyLead = side === 'A' ? w.defenders[0] : w.attackers[0];
  let p = 0;
  list.forEach((id, i) => {
    const c = s.countries[id];
    let commit = i === 0 ? 1 : canReach(s, id, enemyLead) ? 0.35 : 0.15;
    if (id === s.player) commit *= w.posture === 'offensive' ? 1.2 : w.posture === 'defensive' ? 0.85 : 1;
    p += power(c) * commit;
  });
  // Arms and money from sympathetic countries that are not fighting.
  const lead = list[0], other = enemyLead;
  let support = 0;
  for (const c of s.countries) {
    if (!c.alive || w.attackers.includes(c.id) || w.defenders.includes(c.id)) continue;
    if (getRel(s, c.id, lead) >= 30 && getRel(s, c.id, other) <= -30) support += power(c) * 0.05;
  }
  p += Math.min(support, p * 0.8);
  return side === 'D' ? p * 1.25 : p;
}

export interface DeclareResult { war: War; joinedA: number[]; joinedD: number[]; playerCalled: boolean }

export function declareWar(s: GameState, attacker: number, target: number, rng: Rng): DeclareResult {
  const { willDefend, atkAllies } = predictCoalitions(s, attacker, target);
  const w: War = {
    id: s.nextWarId++,
    name: `${name(s, attacker)}–${name(s, target)} War`,
    attackers: [attacker], defenders: [target], score: 0, months: 0, posture: 'balanced',
  };
  // Allies already at war with someone on the same side don't duplicate; AI allies roll to honor.
  const joinedD: number[] = [];
  let playerCalled = false;
  for (const d of willDefend) {
    if (d === s.player) { playerCalled = true; continue; }
    if (rng.chance(0.9)) { w.defenders.push(d); joinedD.push(d); }
  }
  const joinedA: number[] = [];
  for (const a of atkAllies) if (rng.chance(0.5)) { w.attackers.push(a); joinedA.push(a); }
  s.wars.push(w);

  // World reaction
  const prior = getRel(s, attacker, target);
  for (const c of s.countries) {
    if (!c.alive || c.id === attacker || c.id === target) continue;
    let d = prior > -50 ? -6 : -2;
    if (getRel(s, c.id, target) > 30) d -= 10;
    if (joinedD.includes(c.id)) d -= 20;
    if (w.attackers.includes(c.id)) d = 5;
    addRel(s, c.id, attacker, d, 0.6);
  }
  addRel(s, attacker, target, -100, 1);
  s.countries[target].mood += 10;
  s.countries[attacker].mood += prior < -60 ? 3 : -3;
  news(s, `${name(s, attacker)} declares war on ${name(s, target)}!`, 'war');
  if (joinedD.length) news(s, `${joinedD.map((i) => name(s, i)).join(', ')} join${joinedD.length === 1 ? 's' : ''} the war to defend ${name(s, target)}.`, 'war');
  if (joinedA.length) news(s, `${joinedA.map((i) => name(s, i)).join(', ')} join${joinedA.length === 1 ? 's' : ''} ${name(s, attacker)}'s attack.`, 'war');
  return { war: w, joinedA, joinedD, playerCalled };
}

export function joinWar(s: GameState, w: War, c: number, side: 'A' | 'D') {
  if (sideOf(w, c)) return;
  (side === 'A' ? w.attackers : w.defenders).push(c);
  const enemies = side === 'A' ? w.defenders : w.attackers;
  for (const e of enemies) addRel(s, c, e, -60, 0.8);
  news(s, `${name(s, c)} joins the ${w.name} on the side of ${name(s, (side === 'A' ? w.attackers : w.defenders)[0])}.`, 'war');
}

export type Terms = 'annex' | 'reparations' | 'white' | 'concede';

export function canAnnex(s: GameState, winner: number, loser: number) {
  const L = s.countries[loser];
  return L.alive && L.nukes === 0 && canReach(s, winner, loser);
}

/** End a war. winner: 'A' | 'D' | null (white peace). Terms are applied by the winning lead. */
export function endWar(s: GameState, w: War, winner: 'A' | 'D' | null, terms: Terms) {
  s.wars = s.wars.filter((x) => x !== w);
  const lead = winner === 'A' ? w.attackers[0] : winner === 'D' ? w.defenders[0] : -1;
  const loser = winner === 'A' ? w.defenders[0] : winner === 'D' ? w.attackers[0] : -1;
  for (const a of w.attackers) for (const d of w.defenders) addRel(s, a, d, 25, 0.3);
  for (const id of [...w.attackers, ...w.defenders]) {
    const c = s.countries[id];
    if (!warsOf(s, id).length) c.weariness *= 0.3;
  }
  if (winner && lead === s.player) s.stats.warsWon++;
  if (!winner || terms === 'white') {
    news(s, `The ${w.name} ends in a white peace.`, 'peace');
    return;
  }
  const W = s.countries[lead], L = s.countries[loser];
  if (terms === 'annex' && canAnnex(s, lead, loser)) {
    annex(s, lead, loser);
    return;
  }
  if (terms === 'concede') {
    const amt = L.gdp * 0.05;
    L.debt += amt; W.treasury += amt;
    news(s, `${L.name} pays ${W.name} $${amt.toFixed(1)}B to end the ${w.name}.`, 'peace');
    return;
  }
  const amt = L.gdp * 0.1;
  L.debt += amt; W.treasury += amt; L.mood -= 8; W.mood += 6;
  news(s, `${L.name} surrenders and pays $${amt.toFixed(1)}B in reparations to ${W.name}.`, 'peace');
}

export function annex(s: GameState, winner: number, loser: number) {
  const W = s.countries[winner], L = s.countries[loser];
  const gdp = L.gdp * 0.85;
  W.gdp += gdp; W.pop += L.pop; W.equip += L.equip * 0.15; W.treasury += L.treasury * 0.5;
  W.stability = clamp(W.stability - Math.min(35, 8 + 30 * (L.pop / Math.max(W.pop - L.pop, 0.01))), 1, 99);
  L.alive = false; L.owner = winner; L.annexed = { by: winner, gdp, pop: L.pop, month: s.month };
  L.troops = 0; L.equip = 0;
  // Territories it held pass to the winner too.
  for (const c of s.countries) if (c.owner === loser && c.id !== loser) { c.owner = winner; if (c.annexed) c.annexed.by = winner; }
  for (const b of s.blocs) b.members = b.members.filter((m) => m !== loser);
  for (const k of Object.keys(s.pacts)) if (k.split(':').map(Number).includes(loser)) delete s.pacts[k];
  for (const k of Object.keys(s.trade)) if (k.split(':').map(Number).includes(loser)) delete s.trade[k];
  for (const k of Object.keys(s.sanctions)) if (k.split('>').map(Number).includes(loser)) delete s.sanctions[k];
  for (const w of [...s.wars]) {
    w.attackers = w.attackers.filter((x) => x !== loser);
    w.defenders = w.defenders.filter((x) => x !== loser);
    if (!w.attackers.length || !w.defenders.length) s.wars = s.wars.filter((x) => x !== w);
  }
  for (const c of s.countries) {
    if (!c.alive || c.id === winner) continue;
    const d = getRel(s, c.id, loser) > 30 ? -30 : -12;
    addRel(s, c.id, winner, d, 0.7);
  }
  if (winner === s.player) s.stats.annexed++;
  news(s, `${W.name} annexes ${L.name}. ${L.name} ceases to exist as an independent state.`, 'war');
  if (loser === s.player) {
    s.gameOver = { title: 'Conquered', reason: `${W.name} has annexed your country. ${L.name} is no longer independent.` };
  }
}

/** Occupied countries may break free when their occupier is unstable. */
export function stepLiberation(s: GameState, rng: Rng) {
  for (const c of s.countries) {
    if (c.alive || !c.annexed) continue;
    const owner = s.countries[c.owner];
    const years = (s.month - c.annexed.month) / 12;
    const p = Math.max(0, 40 - owner.stability) * 0.0015 + (years < 5 ? 0.001 : 0.0003);
    if (!rng.chance(p)) continue;
    const gdp = Math.min(c.annexed.gdp, owner.gdp * 0.4);
    const pop = Math.min(c.annexed.pop, owner.pop * 0.6);
    owner.gdp -= gdp; owner.pop -= pop;
    c.alive = true; c.owner = c.id; c.gdp = gdp; c.pop = pop; c.annexed = undefined;
    c.troops = c.baseTroops * 0.3; c.equip = c.gdp * 0.02; c.stability = 40; c.approval = 70; c.debt = gdp * 0.3; c.treasury = 0;
    addRel(s, c.id, owner.id, -80, 1);
    news(s, `${c.name} declares independence from ${owner.name} after an uprising!`, owner.id === s.player ? 'you' : 'war');
    owner.mood -= 6;
  }
}

/** Monthly fighting. Returns wars that reached a decisive result and need terms. */
export function stepWars(s: GameState, rng: Rng): { war: War; winner: 'A' | 'D' }[] {
  const decided: { war: War; winner: 'A' | 'D' }[] = [];
  for (const w of [...s.wars]) {
    const A = sidePower(s, w, 'A'), D = sidePower(s, w, 'D');
    const r = A / Math.max(A + D, 0.0001);
    w.score = clamp(w.score + (r - 0.5) * 20 + rng.gauss() * 3, -100, 100);
    w.months++;
    for (const [list, enemyShare] of [[w.attackers, 1 - r], [w.defenders, r]] as const) {
      for (const id of list) {
        const c = s.countries[id];
        let cas = 1;
        if (id === s.player) cas = w.posture === 'offensive' ? 1.6 : w.posture === 'defensive' ? 0.6 : 1;
        const lead = id === list[0];
        c.troops = Math.max(0, c.troops * (1 - 0.003 * enemyShare * 2 * cas * (lead ? 1 : 0.4)));
        c.equip = Math.max(0, c.equip * (1 - 0.006 * enemyShare * 2 * (lead ? 1 : 0.4)));
        c.weariness += lead ? (list === w.attackers ? 0.5 : 0.25) : 0.15;
        if (id === s.player && w.posture === 'offensive') c.weariness += 0.15;
        c.weariness = Math.min(c.weariness, 30);
      }
    }
    // Friendly governments bankroll the side they sympathise with.
    for (const [lead, other] of [[w.attackers[0], w.defenders[0]], [w.defenders[0], w.attackers[0]]]) {
      let aid = 0;
      for (const c of s.countries) {
        if (!c.alive || w.attackers.includes(c.id) || w.defenders.includes(c.id)) continue;
        if (getRel(s, c.id, lead) >= 30 && getRel(s, c.id, other) <= -30) aid += c.gdp * 0.0001;
      }
      const L = s.countries[lead];
      aid = Math.min(aid, L.gdp * 0.015);
      L.treasury += aid;
    }
    if (w.score >= 100) decided.push({ war: w, winner: 'A' });
    else if (w.score <= -100) decided.push({ war: w, winner: 'D' });
  }
  return decided;
}
