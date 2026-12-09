import { Rng } from './rng';
import type { GameState, PendingEvent } from './types';
import { econCtx, stepEconomy } from './economy';
import { stepAI } from './ai';
import { infoEvent, rollRandomEvent, victoryEvent } from './events';
import { endWar, canAnnex, stepLiberation, stepWars } from './war';
import { clamp, news, power, rankBy } from './util';

const logistic = (x: number) => 1 / (1 + Math.exp(-x));

export function dpIncome(s: GameState) {
  const P = s.countries[s.player];
  const rank = rankBy(s, (c) => c.gdp).indexOf(P.id);
  return 2 + (rank < 20 ? 1 : 0) + (rank < 5 ? 1 : 0);
}
export const DP_MAX = 12;

export function electionOdds(s: GameState) {
  const P = s.countries[s.player];
  return logistic((P.approval - (P.gov === 'D' ? 42 : 30)) / 6);
}

/** Advance one month. Returns the new events for the player. */
export function advanceMonth(s: GameState): PendingEvent[] {
  if (s.gameOver) return [];
  const rng = new Rng(s.seed);
  const me = s.player;
  const P = s.countries[me];
  const events: PendingEvent[] = [];

  const ctx = econCtx(s);
  for (const c of s.countries) if (c.alive) stepEconomy(s, c, rng, ctx);

  for (const { war, winner } of stepWars(s, rng)) {
    if (!s.wars.includes(war)) continue;
    const winLead = winner === 'A' ? war.attackers[0] : war.defenders[0];
    const loseLead = winner === 'A' ? war.defenders[0] : war.attackers[0];
    if (winLead === me) {
      if (!s.events.some((e) => e.id === 'victory' && e.data?.war === war.id) && !events.some((e) => e.id === 'victory' && e.data?.war === war.id)) events.push(victoryEvent(s, war));
      continue;
    }
    const W = s.countries[winLead], L = s.countries[loseLead];
    const annex = canAnnex(s, winLead, loseLead) && L.gdp < W.gdp * (loseLead === me ? 0.8 : 0.5) && rng.chance(Math.min(0.9, W.aggression + 0.2));
    endWar(s, war, winner, annex ? 'annex' : 'reparations');
    if (loseLead === me && !annex) events.push(infoEvent('Defeat', `You have lost the ${war.name}. ${W.name} demands reparations of $${(L.gdp * 0.1).toFixed(1)}B, added to your national debt.`, winLead));
    else if (war.attackers.includes(me) || war.defenders.includes(me)) {
      const won = (winner === 'A') === war.attackers.includes(me);
      events.push(infoEvent(won ? 'Allied victory' : 'Allied defeat', `The ${war.name} is over. ${W.name} has defeated ${L.name}.`, winLead));
    }
  }
  if (s.gameOver) return events;

  stepLiberation(s, rng);
  stepAI(s, rng, events);

  // Domestic politics for the player
  if (P.nextElection >= 0 && s.month + 1 >= P.nextElection) {
    const odds = electionOdds(s);
    const share = clamp(50 + (P.approval - (P.gov === 'D' ? 42 : 30)) * 0.6 + rng.gauss() * 2, 20, 85);
    if (rng.chance(odds)) {
      P.nextElection = s.month + 1 + P.term;
      P.mood += 3; s.stats.elections++;
      news(s, `You win re-election with ${share.toFixed(1)}% of the vote.`, 'you');
      events.push(infoEvent('Re-elected!', `Voters have given you another term with ${share.toFixed(1)}% of the vote. Next election in ${P.term / 12} years.`));
    } else {
      s.gameOver = { title: 'Voted out', reason: `You lost the election with ${Math.min(share, 49).toFixed(1)}% of the vote. Approval was ${Math.round(P.approval)}%.` };
    }
  }
  if (!s.gameOver && P.gov !== 'D' && P.stability < 25 && rng.chance((25 - P.stability) * 0.008)) {
    s.gameOver = { title: 'Overthrown', reason: `Army officers have seized power in ${P.capital}. Stability had fallen to ${Math.round(P.stability)}.` };
  }
  if (!s.gameOver && P.stability < 10 && rng.chance(0.06)) {
    s.gameOver = { title: 'Revolution', reason: `Crowds have stormed the government buildings in ${P.capital}. Your government has fallen.` };
  }

  s.dp = Math.min(DP_MAX, s.dp + dpIncome(s));
  s.month++;
  s.history.gdp.push(P.gdp);
  s.history.approval.push(P.approval);
  s.history.stability.push(P.stability);
  s.history.power.push(power(P));
  for (const k of Object.keys(s.history) as (keyof GameState['history'])[]) if (s.history[k].length > 240) s.history[k].shift();

  if (!s.gameOver && !events.length && rng.chance(0.4)) {
    const ev = rollRandomEvent(s, rng);
    if (ev) events.push(ev);
  }
  s.events.push(...events);
  s.seed = rng.seed;
  return events;
}

/** After losing power, keep playing as the next leader of the same country. */
export function continueAsSuccessor(s: GameState) {
  const P = s.countries[s.player];
  s.gameOver = undefined;
  P.approval = 55; P.mood = 5; P.stability = Math.max(P.stability, 45);
  delete P.policies.martial;
  if (P.nextElection >= 0) P.nextElection = s.month + P.term;
  news(s, `A new leader takes office in ${P.capital}.`, 'you');
}
