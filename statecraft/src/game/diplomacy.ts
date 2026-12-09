import { BLOC_DEFS } from '../data/blocs';
import type { Rng } from './rng';
import type { GameState, War } from './types';
import {
  addRel, atWar, canReach, clamp, defenders, getRel, hasPact, hasTrade, news, pairKey, sanctionKey, sanctions, sideOf,
} from './util';
import { canAnnex, declareWar, endWar, predictCoalitions, type Terms } from './war';

export interface ActionInfo {
  id: string;
  label: string;
  desc: string;
  cost: number;
  money?: number;
  enabled: boolean;
  reason?: string;
  danger?: boolean;
}

export function aidAmount(s: GameState) {
  const p = s.countries[s.player];
  return clamp(p.gdp * 0.001, 0.05, 30);
}

export function actionsFor(s: GameState, t: number): ActionInfo[] {
  const me = s.player;
  const T = s.countries[t];
  if (t === me || !T.alive) return [];
  const rel = getRel(s, me, t);
  const war = atWar(s, me, t);
  const pact = hasPact(s, me, t);
  const trade = hasTrade(s, me, t);
  const sanc = sanctions(s, me, t);
  const allied = pact || defenders(s, me, BLOC_DEFS).includes(t);
  const out: ActionInfo[] = [];
  const dp = s.dp;
  const a = (x: Omit<ActionInfo, 'enabled'> & { enabled?: boolean }) => {
    let enabled = x.enabled ?? true;
    let reason = x.reason;
    if (enabled && dp < x.cost) { enabled = false; reason = `Needs ${x.cost} diplomatic points`; }
    out.push({ ...x, enabled, reason });
  };
  a({ id: 'visit', label: 'State visit', desc: 'Send your foreign minister. Improves relations.', cost: 1, enabled: !war, reason: war ? 'You are at war' : undefined });
  const amt = aidAmount(s);
  a({ id: 'aid', label: `Send $${fmtB(amt)} aid`, desc: 'Grants improve relations, more so for small economies.', cost: 1, money: amt, enabled: !war, reason: war ? 'You are at war' : undefined });
  if (!trade) {
    const blocked = war ? 'You are at war' : sanc || sanctions(s, t, me) ? 'Sanctions are in place' : rel < 0 ? 'Relations must be at least 0' : undefined;
    a({ id: 'trade', label: 'Propose trade deal', desc: 'Both economies grow faster. Bigger partners help more.', cost: 2, enabled: !blocked, reason: blocked });
  } else a({ id: 'cancelTrade', label: 'Cancel trade deal', desc: 'Ends the agreement. They will be upset.', cost: 1, danger: true });
  if (!pact) {
    const blocked = war ? 'You are at war' : allied ? 'Already allied through a bloc' : rel < 40 ? 'Relations must be at least 40' : undefined;
    a({ id: 'pact', label: 'Propose defense pact', desc: 'You defend each other if attacked.', cost: 3, enabled: !blocked, reason: blocked });
  } else a({ id: 'breakPact', label: 'Break defense pact', desc: 'Ends the alliance. Allies will trust you less.', cost: 1, danger: true });
  if (!sanc) a({ id: 'sanction', label: 'Impose sanctions', desc: 'Hurts their economy (and yours a little).', cost: 1, danger: true });
  else a({ id: 'liftSanction', label: 'Lift sanctions', desc: 'Ends your sanctions on them.', cost: 1 });
  a({ id: 'denounce', label: 'Denounce publicly', desc: 'Worsens relations. Plays well at home if they are a rival.', cost: 1, danger: true });
  if (!war) {
    const blocked = allied ? 'Break your alliance first' : !canReach(s, me, t) ? 'Out of reach: not a neighbour and your military cannot project power that far' : undefined;
    a({ id: 'war', label: 'Declare war', desc: 'Their allies may join. The world will judge you.', cost: 2, danger: true, enabled: !blocked, reason: blocked });
  }
  return out;
}

export function fmtB(v: number) {
  if (v >= 1000) return `${(v / 1000).toFixed(v >= 10000 ? 1 : 2)}T`;
  if (v >= 100) return `${v.toFixed(0)}B`;
  if (v >= 10) return `${v.toFixed(1)}B`;
  if (v >= 1) return `${v.toFixed(2)}B`;
  return `${(v * 1000).toFixed(0)}M`;
}

export interface ActionResult { ok: boolean; msg: string; war?: War; playerCalled?: boolean }

export function doAction(s: GameState, id: string, t: number, rng: Rng): ActionResult {
  const info = actionsFor(s, t).find((x) => x.id === id);
  if (!info || !info.enabled) return { ok: false, msg: info?.reason ?? 'Not possible right now.' };
  const me = s.player, P = s.countries[me], T = s.countries[t];
  s.dp -= info.cost;
  const rel = getRel(s, me, t);
  switch (id) {
    case 'visit': {
      const gain = Math.round(rng.range(6, 12) * (rel > 60 ? 0.5 : 1));
      addRel(s, me, t, gain);
      return { ok: true, msg: `${T.name} welcomes your delegation. Relations +${gain}.` };
    }
    case 'aid': {
      const amt = info.money!;
      P.treasury -= amt;
      if (P.treasury < 0) { P.debt -= P.treasury; P.treasury = 0; }
      const gain = Math.round(4 + clamp((60 * amt) / T.gdp, 0, 20));
      addRel(s, me, t, gain);
      T.shock += clamp((amt / T.gdp) * 50, 0, 2);
      news(s, `You send $${fmtB(amt)} in aid to ${T.name}.`, 'you');
      return { ok: true, msg: `${T.name} thanks you for the aid. Relations +${gain}.` };
    }
    case 'trade': {
      const p = clamp((rel - 5) / 45, 0.05, 0.95) + (T.gdp < P.gdp ? 0.1 : 0);
      if (!rng.chance(p)) { addRel(s, me, t, -2); return { ok: false, msg: `${T.name} turns down a trade deal for now. Better relations will help.` }; }
      s.trade[pairKey(me, t)] = 1; s.stats.deals++;
      addRel(s, me, t, 5);
      news(s, `You sign a trade agreement with ${T.name}.`, 'you');
      return { ok: true, msg: `Trade deal signed with ${T.name}!` };
    }
    case 'cancelTrade':
      delete s.trade[pairKey(me, t)];
      addRel(s, me, t, -15);
      news(s, `You cancel your trade agreement with ${T.name}.`, 'you');
      return { ok: true, msg: `Trade deal with ${T.name} cancelled.` };
    case 'pact': {
      const hostile = defenders(s, t, BLOC_DEFS).find((d) => getRel(s, d, me) < -40 || atWar(s, d, me));
      if (hostile !== undefined) return { ok: false, msg: `${T.name} refuses: it is bound to ${s.countries[hostile].name}, which is hostile to you.` };
      const p = clamp((rel - 40) / 40, 0.05, 0.9) + (P.gdp > T.gdp ? 0.1 : 0);
      if (!rng.chance(p)) return { ok: false, msg: `${T.name} is not ready for an alliance. Raise relations further.` };
      s.pacts[pairKey(me, t)] = 1;
      addRel(s, me, t, 10);
      news(s, `You sign a mutual defense pact with ${T.name}.`, 'you');
      return { ok: true, msg: `${T.name} is now your ally.` };
    }
    case 'breakPact':
      delete s.pacts[pairKey(me, t)];
      addRel(s, me, t, -30);
      for (const d of defenders(s, me, BLOC_DEFS)) addRel(s, me, d, -5);
      news(s, `You break your defense pact with ${T.name}.`, 'you');
      return { ok: true, msg: `Alliance with ${T.name} ended.` };
    case 'sanction': {
      s.sanctions[sanctionKey(me, t)] = 1;
      addRel(s, me, t, -25, 0.8);
      for (const c of s.countries) if (c.alive && c.id !== t && c.id !== me && getRel(s, c.id, t) > 50) addRel(s, me, c.id, -4);
      let extra = '';
      if (!sanctions(s, t, me) && T.gdp > P.gdp * 0.3 && rng.chance(0.6)) {
        s.sanctions[sanctionKey(t, me)] = 1;
        extra = ` ${T.name} retaliates with sanctions of its own.`;
      }
      news(s, `You impose sanctions on ${T.name}.${extra}`, 'you');
      return { ok: true, msg: `Sanctions on ${T.name} are in force.${extra}` };
    }
    case 'liftSanction':
      delete s.sanctions[sanctionKey(me, t)];
      addRel(s, me, t, 10);
      news(s, `You lift sanctions on ${T.name}.`, 'you');
      return { ok: true, msg: `Sanctions on ${T.name} lifted.` };
    case 'denounce':
      addRel(s, me, t, -15, 0.7);
      if (rel < -30) P.mood += 1.5;
      news(s, `You publicly denounce ${T.name}.`, 'you');
      return { ok: true, msg: `You denounce ${T.name}. Relations -15.` };
    case 'war': {
      const r = declareWar(s, me, t, rng);
      return { ok: true, msg: `War declared on ${T.name}.`, war: r.war, playerCalled: r.playerCalled };
    }
  }
  return { ok: false, msg: 'Unknown action' };
}

export { predictCoalitions };

/** The player's view of a war: their score (positive = winning), and whether they lead their side. */
export function playerView(s: GameState, w: War) {
  const side = sideOf(w, s.player);
  const score = side === 'A' ? w.score : -w.score;
  const myLead = side === 'A' ? w.attackers[0] : w.defenders[0];
  const enemyLead = side === 'A' ? w.defenders[0] : w.attackers[0];
  return { side, score, leads: myLead === s.player, enemyLead };
}

export function peaceChance(s: GameState, w: War, terms: Terms): number {
  const v = playerView(s, w);
  const sc = v.score;
  const E = s.countries[v.enemyLead];
  const tired = Math.min(0.3, E.weariness / 60) + Math.min(0.2, w.months / 120);
  switch (terms) {
    case 'white': return clamp(0.35 + sc / 120 + tired, 0, 0.95);
    case 'reparations': return sc < 40 ? 0 : clamp((sc - 35) / 60 + tired, 0, 0.95);
    case 'annex': return sc < 85 || !canAnnex(s, s.player, v.enemyLead) ? 0 : 0.75;
    case 'concede': return clamp(0.55 - sc / 100 + tired, 0, 0.97);
  }
}

export function offerPeace(s: GameState, w: War, terms: Terms, rng: Rng): ActionResult {
  const v = playerView(s, w);
  if (!v.leads) return { ok: false, msg: 'Only the leader of your side can negotiate peace.' };
  if (s.dp < 1) return { ok: false, msg: 'Needs 1 diplomatic point.' };
  s.dp -= 1;
  const p = peaceChance(s, w, terms);
  const E = s.countries[v.enemyLead];
  if (!rng.chance(p)) return { ok: false, msg: `${E.name} rejects your peace terms.` };
  if (terms === 'white') endWar(s, w, null, 'white');
  else if (terms === 'concede') endWar(s, w, v.side === 'A' ? 'D' : 'A', 'concede');
  else endWar(s, w, v.side!, terms);
  return { ok: true, msg: `${E.name} accepts. The war is over.` };
}

export function leaveWar(s: GameState, w: War): ActionResult {
  const v = playerView(s, w);
  if (v.leads) return { ok: false, msg: 'You lead this side. Negotiate peace instead.' };
  w.attackers = w.attackers.filter((x) => x !== s.player);
  w.defenders = w.defenders.filter((x) => x !== s.player);
  const lead = v.side === 'A' ? w.attackers[0] : w.defenders[0];
  if (lead !== undefined) addRel(s, s.player, lead, -25);
  news(s, `You withdraw from the ${w.name}.`, 'you');
  return { ok: true, msg: 'Your forces withdraw from the war.' };
}

/* ---------------- Blocs ---------------- */

export function blocStatus(s: GameState, blocId: string) {
  const def = BLOC_DEFS.find((d) => d.id === blocId)!;
  const bloc = s.blocs.find((b) => b.id === blocId)!;
  const me = s.player, P = s.countries[me];
  const member = bloc.members.includes(me);
  const others = bloc.members.filter((m) => m !== me && s.countries[m].alive);
  const avg = others.length ? others.reduce((t, m) => t + getRel(s, me, m), 0) / others.length : 0;
  let reason: string | undefined;
  const veto = others.filter((m) => getRel(s, me, m) < -20).sort((a, b) => getRel(s, me, a) - getRel(s, me, b))[0];
  if (!member) {
    if (def.regions.length && !def.regions.includes(P.region)) reason = 'Your country is outside its region';
    else if (def.govs.length && !def.govs.includes(P.gov)) reason = 'Your system of government does not qualify';
    else if (others.some((m) => atWar(s, me, m))) reason = 'You are at war with a member';
    else if (def.defensive && BLOC_DEFS.some((d) => d.defensive && d.id !== def.id && s.blocs.find((b) => b.id === d.id)!.members.includes(me)))
      reason = 'Leave your current military alliance first';
    else if (avg < def.joinRelation) reason = `Average relations with members must be ${def.joinRelation}+ (now ${Math.round(avg)})`;
    else if (veto !== undefined) reason = `${s.countries[veto].name} would veto (relations ${getRel(s, me, veto)})`;
    else if (s.dp < 3) reason = 'Needs 3 diplomatic points';
  }
  return { def, bloc, member, avg, canJoin: !member && !reason, reason };
}

export function joinBloc(s: GameState, blocId: string): ActionResult {
  const st = blocStatus(s, blocId);
  if (!st.canJoin) return { ok: false, msg: st.reason ?? 'Cannot join.' };
  s.dp -= 3;
  st.bloc.members.push(s.player);
  for (const m of st.bloc.members) addRel(s, s.player, m, 10);
  news(s, `You join the ${st.def.name}.`, 'you');
  return { ok: true, msg: `Welcome to the ${st.def.short}!` };
}

export function leaveBloc(s: GameState, blocId: string): ActionResult {
  const st = blocStatus(s, blocId);
  if (!st.member) return { ok: false, msg: 'Not a member.' };
  st.bloc.members = st.bloc.members.filter((m) => m !== s.player);
  for (const m of st.bloc.members) addRel(s, s.player, m, -15);
  news(s, `You leave the ${st.def.name}.`, 'you');
  return { ok: true, msg: `You have left the ${st.def.short}.` };
}

export { hasTrade, hasPact };
