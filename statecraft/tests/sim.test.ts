import { describe, expect, it } from 'vitest';
import { newGame } from '../src/game/init';
import { advanceMonth } from '../src/game/turn';
import { resolveEvent } from '../src/game/events';
import { Rng } from '../src/game/rng';
import { loadWorld } from '../src/map/geo';
import { COUNTRY_DEFS } from '../src/data/countries';
import { actionsFor, doAction } from '../src/game/diplomacy';
import { power, rankBy } from '../src/game/util';
import { budget } from '../src/game/economy';

function play(iso: string, months: number, seed: number) {
  const s = newGame(iso, seed);
  const rng = new Rng(seed + 1);
  for (let m = 0; m < months && !s.gameOver; m++) {
    while (s.events.length) resolveEvent(s, s.events[0], rng.int(0, s.events[0].options.length - 1), rng);
    advanceMonth(s);
  }
  return s;
}

describe('world geography', () => {
  it('maps every country to a shape or marker', () => {
    const w = loadWorld();
    const drawn = new Set(w.features.map((f) => f.country));
    const missing = COUNTRY_DEFS.filter((_d, i) => !drawn.has(i) && !w.marker[i]).map((d) => d.iso3);
    expect(missing).toEqual([]);
    const idx = (iso: string) => COUNTRY_DEFS.findIndex((d) => d.iso3 === iso);
    expect(w.adj[idx('FRA')]).toContain(idx('DEU'));
    expect(w.adj[idx('USA')]).toContain(idx('CAN'));
    expect([...w.adj[idx('GBR')], ...w.near[idx('GBR')]]).toContain(idx('FRA'));
    expect([...w.adj[idx('TWN')], ...w.near[idx('TWN')]]).toContain(idx('CHN'));
  });
});

describe('simulation', () => {
  it('starts with sensible numbers', () => {
    const s = newGame('USA', 42);
    const us = s.countries[s.player];
    expect(us.gdp).toBeGreaterThan(30000);
    const b = budget(us);
    expect((-b.balance / us.gdp) * 100).toBeGreaterThan(4);
    expect((-b.balance / us.gdp) * 100).toBeLessThan(8);
    const top = rankBy(s, power).slice(0, 6).map((i) => s.countries[i].iso3);
    expect(top[0]).toBe('USA');
    expect(top).toContain('CHN');
    expect(s.wars.length).toBe(1);
  });

  for (const [iso, seed] of [['USA', 1], ['IND', 2], ['DEU', 3], ['NGA', 4], ['RUS', 5], ['BRA', 6]] as const) {
    it(`runs 15 years as ${iso} without breaking`, () => {
      const s = play(iso, 180, seed);
      for (const c of s.countries) {
        for (const v of [c.gdp, c.pop, c.debt, c.treasury, c.approval, c.stability, c.equip, c.troops, c.inflation, c.tech]) {
          expect(Number.isFinite(v)).toBe(true);
        }
        if (c.alive) expect(c.gdp).toBeGreaterThan(0);
      }
      expect(s.rel.every((r) => Number.isFinite(r) && r >= -100 && r <= 100)).toBe(true);
      const P = s.countries[s.player];
      const top = rankBy(s, (c) => c.gdp).slice(0, 8).map((i) => `${s.countries[i].iso3} ${(s.countries[i].gdp / 1000).toFixed(1)}T`);
      console.log(`${iso} seed ${seed}: month ${s.month} ${s.gameOver ? `GAME OVER (${s.gameOver.title})` : ''} gdp ${(P.gdp).toFixed(0)}B growth ${P.growth.toFixed(1)} approval ${P.approval.toFixed(0)} stab ${P.stability.toFixed(0)} debt ${(P.debt / P.gdp * 100).toFixed(0)}% infl ${P.inflation.toFixed(1)} | wars ${s.wars.length} dead ${s.countries.filter((c) => !c.alive).map((c) => c.iso3).join(',')} | ${top.join(', ')}`);
      console.log('  news:', s.news.filter((n) => n.kind === 'war' || n.kind === 'peace').slice(-8).map((n) => n.text).join(' / '));
    });
  }

  it('diplomacy actions work', () => {
    const s = newGame('FRA', 9);
    const rng = new Rng(3);
    const t = s.countries.findIndex((c) => c.iso3 === 'BRA');
    s.dp = 12;
    const acts = actionsFor(s, t);
    expect(acts.find((a) => a.id === 'visit')?.enabled).toBe(true);
    const r = doAction(s, 'visit', t, rng);
    expect(r.ok).toBe(true);
    expect(s.dp).toBe(11);
    const w = doAction(s, 'war', s.countries.findIndex((c) => c.iso3 === 'DEU'), rng);
    expect(w.ok).toBe(false); // NATO ally
  });
});

describe('war and conquest', () => {
  it('lets the player conquer a weak neighbour and recolours it', () => {
    const s = newGame('USA', 11);
    const rng = new Rng(5);
    const cub = s.countries.findIndex((c) => c.iso3 === 'CUB');
    s.dp = 12;
    const r = doAction(s, 'war', cub, rng);
    expect(r.ok).toBe(true);
    let victory = null as null | (typeof s.events)[number];
    for (let m = 0; m < 36 && !victory; m++) {
      for (const ev of [...s.events]) {
        if (ev.id === 'victory') { victory = ev; break; }
        resolveEvent(s, ev, ev.id === 'peace_surrender' || ev.id === 'peace_white' ? 1 : 0, rng);
      }
      if (!victory) advanceMonth(s);
    }
    expect(victory).not.toBeNull();
    resolveEvent(s, victory!, 0, rng);
    expect(s.countries[cub].alive).toBe(false);
    expect(s.countries[cub].owner).toBe(s.player);
    expect(s.stats.annexed).toBe(1);
  });

  it('ends the game when voted out, and lets you continue as successor', async () => {
    const { continueAsSuccessor } = await import('../src/game/turn');
    const s = newGame('GBR', 3);
    const P = s.countries[s.player];
    P.nextElection = 1; P.approval = 5; P.mood = -50; P.stabBias = 0;
    for (let i = 0; i < 3 && !s.gameOver; i++) { s.events = []; advanceMonth(s); }
    expect(s.gameOver?.title).toBe('Voted out');
    continueAsSuccessor(s);
    expect(s.gameOver).toBeUndefined();
    advanceMonth(s);
  });
});
