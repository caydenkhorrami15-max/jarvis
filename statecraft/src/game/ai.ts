import { BLOC_DEFS } from '../data/blocs';
import type { Rng } from './rng';
import type { GameState, PendingEvent } from './types';
import { budget } from './economy';
import { callToArms, pactOffer, peaceOffer, tradeOffer, warDeclaredOnYou } from './events';
import { addRel, atWar, canReach, clamp, defenders, getRel, hasPact, hasTrade, news, pairKey, sanctionKey, sanctions, warsOf } from './util';
import { declareWar, endWar, predictCoalitions } from './war';
import { power } from './util';
import { loadWorld } from '../map/geo';

const logistic = (x: number) => 1 / (1 + Math.exp(-x));

export function stepAI(s: GameState, rng: Rng, events: PendingEvent[]) {
  const me = s.player;
  const n = s.countries.length;
  const world = loadWorld();

  // Relations slowly return toward their long-run baseline.
  for (let a = 0; a < n; a++) {
    if (!s.countries[a].alive) continue;
    for (let b = a + 1; b < n; b++) {
      const i = a * n + b;
      const r = s.rel[i], base = s.baseRel[i];
      if (Math.abs(base - r) < 0.5) continue;
      const v = Math.round(r + (base - r) * 0.04 + (base > r ? 0.4 : -0.4));
      s.rel[i] = s.rel[b * n + a] = clamp(v, -100, 100);
    }
  }

  let offers = 0;
  for (const c of s.countries) {
    if (!c.alive || c.id === me) continue;
    // Budget housekeeping
    const bud = budget(c);
    const def = (-bud.balance / c.gdp) * 100;
    if (def > 7) c.tax = Math.min(c.tax + 0.1, 60);
    else if (def < -2 && !(c.oil && c.gov === 'M')) c.tax = Math.max(c.tax - 0.05, 4);
    const fighting = warsOf(s, c.id).length > 0;
    const milTarget = fighting ? Math.max(c.base.mil * 1.3, 4) : c.base.mil;
    c.spend.mil += (milTarget - c.spend.mil) * 0.05;

    const rel = getRel(s, c.id, me);
    // Offers to the player
    if (offers < 1 && rel >= 35 && !hasTrade(s, c.id, me) && !sanctions(s, me, c.id) && !sanctions(s, c.id, me) && !atWar(s, c.id, me) && rng.chance(0.012)) {
      events.push(tradeOffer(s, c.id)); offers++;
    } else if (offers < 1 && rel >= 65 && !hasPact(s, c.id, me) && !defenders(s, me, BLOC_DEFS).includes(c.id) && !atWar(s, c.id, me) && rng.chance(0.006)) {
      const hostileToMe = defenders(s, c.id, BLOC_DEFS).some((d) => getRel(s, d, me) < -40);
      if (!hostileToMe) { events.push(pactOffer(s, c.id)); offers++; }
    }
    // Hostility toward the player
    if (rel <= -60 && c.gdp > 100 && !sanctions(s, c.id, me) && rng.chance(0.01)) {
      s.sanctions[sanctionKey(c.id, me)] = 1;
      news(s, `${c.name} imposes sanctions on you.`, 'you');
    }
    if (rel <= -70 && !atWar(s, c.id, me) && c.gov !== 'D' && rng.chance(0.004 * c.aggression) && canReach(s, c.id, me)) {
      const P = s.countries[me];
      if (P.nukes === 0 || c.nukes > 0) {
        const { willDefend } = predictCoalitions(s, c.id, me);
        const theirs = power(c);
        const ours = power(P) * 1.25 + willDefend.reduce((t, d) => t + power(s.countries[d]) * 0.35, 0);
        if (theirs > ours * 1.6) {
          const r = declareWar(s, c.id, me, rng);
          events.push(warDeclaredOnYou(s, r.war));
        }
      }
    }
    // AI-vs-AI conflicts (rare)
    if (c.aggression > 0.3 && c.gov !== 'D' && rng.chance(0.005 * c.aggression)) {
      const targets = [...world.adj[c.id], ...world.near[c.id]].filter((t) => t !== me && s.countries[t].alive && getRel(s, c.id, t) < -45 && !atWar(s, c.id, t)
        && !defenders(s, c.id, BLOC_DEFS).includes(t));
      for (const t of targets) {
        const T = s.countries[t];
        if (T.nukes > 0 && c.nukes === 0) continue;
        const { willDefend } = predictCoalitions(s, c.id, t);
        const defPow = power(T) * 1.25 + willDefend.reduce((x, d) => x + power(s.countries[d]) * 0.35, 0);
        if (power(c) > defPow * 1.5) {
          const r = declareWar(s, c.id, t, rng);
          if (r.playerCalled) events.push(callToArms(s, r.war));
          break;
        }
      }
    }
  }

  // Flavor: AI countries sign trade deals with each other.
  if (rng.chance(0.25)) {
    const big = s.countries.filter((c) => c.alive && c.id !== me && c.gdp > 150);
    const a = rng.pick(big), b = rng.pick(big);
    if (a !== b && getRel(s, a.id, b.id) > 30 && !hasTrade(s, a.id, b.id) && !sanctions(s, a.id, b.id) && !sanctions(s, b.id, a.id)) {
      s.trade[pairKey(a.id, b.id)] = 1;
      addRel(s, a.id, b.id, 5);
      news(s, `${a.name} and ${b.name} sign a trade agreement.`, 'diplo');
    }
  }

  // Peace in wars the player does not lead.
  for (const w of [...s.wars]) {
    const playerIn = w.attackers.includes(me) || w.defenders.includes(me);
    const playerLeads = w.attackers[0] === me || w.defenders[0] === me;
    if (!playerLeads) {
      if (w.months > 12 && Math.abs(w.score) < 35 && rng.chance(0.03)) endWar(s, w, null, 'white');
      else if (w.score <= -70 && rng.chance(0.1)) endWar(s, w, 'D', 'reparations');
      else if (w.score >= 70 && rng.chance(0.1)) endWar(s, w, 'A', 'reparations');
      continue;
    }
    if (!playerIn || s.events.some((e) => e.data?.war === w.id) || events.some((e) => e.data?.war === w.id)) continue;
    const sp = w.attackers[0] === me ? w.score : -w.score;
    if (sp >= 60 && rng.chance(0.12)) events.push(peaceOffer(s, w, 'surrender'));
    else if (w.months > 15 && Math.abs(sp) < 30 && rng.chance(0.05)) events.push(peaceOffer(s, w, 'white'));
  }

  // Elections and coups abroad.
  for (const c of s.countries) {
    if (!c.alive || c.id === me) continue;
    if (c.nextElection >= 0 && s.month >= c.nextElection) {
      c.nextElection = s.month + c.term;
      const keeps = rng.chance(logistic((c.approval - 45) / 8));
      const notable = c.gdp > 400 || world.adj[me].includes(c.id) || Math.abs(getRel(s, c.id, me)) > 50;
      if (!keeps) {
        c.approval = rng.range(55, 65); c.mood = 0;
        const shift = rng.range(-12, 12);
        addRel(s, c.id, me, shift, 0.7);
        if (notable) news(s, `${c.name}: the opposition wins the election. Relations with you ${shift >= 0 ? 'warm' : 'cool'}.`, 'politics');
      } else if (notable) news(s, `${c.name}: the governing party wins re-election.`, 'politics');
    }
    if (c.gov !== 'D' && c.stability < 20 && rng.chance(0.012)) {
      c.gov = 'A'; c.stability = 45; c.approval = 50; c.nextElection = -1;
      for (const d of s.countries) if (d.alive && d.gov === 'D') addRel(s, c.id, d.id, -8);
      news(s, `Military coup in ${c.name}! A junta seizes power.`, 'politics');
    }
  }
}
