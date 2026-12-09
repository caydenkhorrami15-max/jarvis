import './style.css';
import { MapView, type MapMode } from './map/MapView';
import { BLOC_DEFS } from './data/blocs';
import { newGame } from './game/init';
import { advanceMonth, continueAsSuccessor, dpIncome, DP_MAX, electionOdds } from './game/turn';
import { resolveEvent } from './game/events';
import { Rng } from './game/rng';
import type { Country, GameState, PendingEvent, War } from './game/types';
import {
  actionsFor, blocStatus, doAction, joinBloc, leaveBloc, leaveWar, offerPeace, peaceChance, playerView, predictCoalitions,
} from './game/diplomacy';
import { budget, interestRate, POLICIES } from './game/economy';
import { atWar, blocsOf, defenders, gdpPerCap, getRel, hasPact, hasTrade, monthName, power, rankBy, sanctions, shortMonth, warsOf } from './game/util';
import { canAnnex, sidePower } from './game/war';
import { clearLocal, exportCode, importCode, loadLocal, saveLocal } from './game/save';
import { cls, esc, flag, GOV, money, name, pct, people, REGION, relLabel, signed, sparkline, usd } from './ui/format';
import { closeModal, modalBody, modalOpen, openModal, toast } from './ui/modal';

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const panel = $('panel');
const statsEl = $('stats');

let s: GameState | null = null;
let map: MapView;
let autoTimer = 0;

const me = () => s!.countries[s!.player];
function withRng<T>(fn: (r: Rng) => T): T {
  const r = new Rng(s!.seed);
  const out = fn(r);
  s!.seed = r.seed;
  return out;
}
function persist() { if (s) saveLocal(s); }

/* ------------------------------ Top bar ------------------------------ */

function renderTop() {
  if (!s) return;
  const P = me();
  $('meFlag').textContent = flag(P.iso2);
  $('meName').textContent = P.name;
  $('date').textContent = monthName(s.month);
  const bud = budget(P);
  const wars = warsOf(s, P.id).length;
  const elec = P.nextElection >= 0 ? P.nextElection - s.month : -1;
  const stat = (label: string, value: string, c = '') => `<div class="stat"><span>${label}</span><b class="${c}">${value}</b></div>`;
  statsEl.innerHTML = [
    stat('GDP', `${money(P.gdp)} <small class="${P.growth >= 0 ? 'up' : 'down'}">${signed(P.growth)}%</small>`),
    stat('Approval', pct(P.approval, 0), cls(P.approval, 50, 38)),
    stat('Stability', Math.round(P.stability).toString(), cls(P.stability, 60, 30)),
    stat('Budget', `${signed((bud.balance / P.gdp) * 100)}% GDP`, bud.balance >= 0 ? 'up' : bud.balance / P.gdp < -0.06 ? 'down' : ''),
    stat('Diplomacy', `${s.dp}/${DP_MAX}`),
    elec >= 0 ? stat('Election', `${elec} mo · ${Math.round(electionOdds(s) * 100)}%`, elec <= 6 ? (electionOdds(s) < 0.5 ? 'down' : 'warn') : '') : stat('Elections', 'None'),
    wars ? stat('At war', `${wars} war${wars > 1 ? 's' : ''}`, 'down') : '',
  ].join('');
  ($('nextBtn') as HTMLButtonElement).disabled = !!s.gameOver;
}

/* ------------------------------ Panel ------------------------------ */

let selected = -1;

function select(id: number, zoom = false) {
  if (!s) return;
  selected = id;
  map.selected = id;
  map.redraw();
  renderPanel();
  panel.classList.add('open');
  panel.scrollTop = 0;
  if (zoom) map.zoomToCountry(id);
}

function statGrid(c: Country) {
  const bud = budget(c);
  const pRank = rankBy(s!, power).indexOf(c.id) + 1;
  const gRank = rankBy(s!, (x) => x.gdp).indexOf(c.id) + 1;
  const cell = (label: string, value: string, k = '') => `<div><span>${label}</span><b class="${k}">${value}</b></div>`;
  return `<div class="grid">
    ${cell('Population', people(c.pop))}
    ${cell(`GDP · #${gRank} in world`, money(c.gdp))}
    ${cell('GDP per person', usd(gdpPerCap(c)))}
    ${cell('Growth', `${signed(c.growth)}%`, c.growth >= 0 ? 'up' : 'down')}
    ${cell('Inflation', pct(c.inflation), c.inflation > 8 ? 'down' : '')}
    ${cell('Unemployment', pct(c.unemployment), c.unemployment > c.naturalUnemp + 2 ? 'down' : '')}
    ${cell('Government debt', `${pct((c.debt / c.gdp) * 100, 0)} of GDP`, c.debt / c.gdp > 1.2 ? 'warn' : '')}
    ${cell('Budget balance', `${signed((bud.balance / c.gdp) * 100)}% GDP`, bud.balance >= 0 ? 'up' : bud.balance / c.gdp < -0.06 ? 'down' : '')}
    ${cell(`Military power · #${pRank}`, Math.round(power(c)).toLocaleString('en-US'))}
    ${cell('Active troops', `${Math.round(c.troops).toLocaleString('en-US')}K`)}
    ${cell('Cash reserves', money(c.treasury))}
    ${cell('Nuclear warheads', c.nukes ? c.nukes.toLocaleString('en-US') : c.nukeProgress > 0 ? `Program ${Math.round(c.nukeProgress)}%` : 'None')}
    ${cell('Approval', `${Math.round(c.approval)}%`, c.approval < 38 ? 'down' : '')}
    ${cell('Stability', `${Math.round(c.stability)}`, c.stability < 30 ? 'down' : '')}
  </div>`;
}

function warCard(w: War) {
  const st = s!;
  const involved = w.attackers.includes(st.player) || w.defenders.includes(st.player);
  const list = (ids: number[]) => ids.map((i) => name(st.countries[i])).join(', ');
  let sc = w.score, mineLabel = '';
  if (involved) { const v = playerView(st, w); sc = v.score; mineLabel = sc >= 0 ? `Winning ${signed(sc, 0)}` : `Losing ${signed(sc, 0)}`; }
  const bar = sc >= 0
    ? `<i style="left:50%;width:${sc / 2}%;background:var(--green)"></i>`
    : `<i style="left:${50 + sc / 2}%;width:${-sc / 2}%;background:var(--red)"></i>`;
  let controls = '';
  if (involved) {
    const v = playerView(st, w);
    if (v.leads) {
      const chance = (t: 'white' | 'reparations' | 'annex' | 'concede') => Math.round(peaceChance(st, w, t) * 100);
      const E = st.countries[v.enemyLead];
      controls = `
        <div class="seg" role="group" aria-label="War posture">
          ${(['offensive', 'balanced', 'defensive'] as const).map((p) => `<button type="button" data-act="posture" data-war="${w.id}" data-p="${p}" aria-pressed="${w.posture === p}">${p[0].toUpperCase() + p.slice(1)}</button>`).join('')}
        </div>
        <div class="note">${w.posture === 'offensive' ? 'Pushing hard: faster gains, heavier losses and war weariness.' : w.posture === 'defensive' ? 'Digging in: fewer losses, slower progress.' : 'Steady pressure.'}</div>
        <h3 style="margin-top:12px;font-size:17px">Peace terms · 1 diplomatic point</h3>
        <div class="peace">
          <button type="button" data-act="peace" data-war="${w.id}" data-t="white">White peace<small>${chance('white')}% they accept</small></button>
          <button type="button" data-act="peace" data-war="${w.id}" data-t="reparations">Demand reparations<small>${chance('reparations')}% · ${money(E.gdp * 0.1)}</small></button>
          <button type="button" data-act="peace" data-war="${w.id}" data-t="annex" ${canAnnex(st, st.player, v.enemyLead) ? '' : 'disabled'}>Demand annexation<small>${canAnnex(st, st.player, v.enemyLead) ? `${chance('annex')}% they accept` : E.nukes ? 'Nuclear power' : 'Out of reach'}</small></button>
          <button type="button" data-act="peace" data-war="${w.id}" data-t="concede">Pay them to stop<small>${chance('concede')}% · ${money(me().gdp * 0.05)}</small></button>
        </div>`;
    } else {
      controls = `<div class="row-btns"><button class="btn" type="button" data-act="leavewar" data-war="${w.id}">Withdraw from this war</button></div>`;
    }
  }
  const pa = Math.round(sidePower(st, w, 'A')), pd = Math.round(sidePower(st, w, 'D'));
  return `<div class="war">
    <h4>${esc(w.name)}</h4>
    <div class="sides"><b>Attacking:</b> ${list(w.attackers)}<br><b>Defending:</b> ${list(w.defenders)}</div>
    <div class="score" role="img" aria-label="War score"><i class="mid"></i>${bar}</div>
    <div class="note">${involved ? `<b class="${sc >= 0 ? 'up' : 'down'}">${mineLabel}</b> · ` : `Score ${signed(w.score, 0)} for the attackers · `}${w.months} months · strength ${pa.toLocaleString('en-US')} vs ${pd.toLocaleString('en-US')}</div>
    ${controls}
  </div>`;
}

function renderPanel() {
  if (!s) { panel.innerHTML = ''; return; }
  const id = selected >= 0 ? selected : s.player;
  const c = s.countries[id];
  const isMe = id === s.player;
  const blocs = blocsOf(s, id).map((b) => BLOC_DEFS.find((d) => d.id === b.id)!.short);
  const occupied = s.countries.filter((x) => !x.alive && x.owner === id && x.annexed);
  const head = `<button class="close" type="button" data-act="closepanel" aria-label="Close">×</button>
    <div class="dossier-head"><span class="flag">${flag(c.iso2)}</span><div><h2>${esc(c.name)}</h2>
    <div class="sub">${esc(c.capital)} · ${GOV[c.gov]} · ${REGION[c.region] ?? c.region}</div></div></div>`;
  let html = head;
  if (isMe) {
    const P = c;
    html += `<div class="badges"><span class="badge gold">Your country</span>${blocs.map((b) => `<span class="badge">${esc(b)}</span>`).join('')}${occupied.length ? `<span class="badge red">Occupying ${occupied.length}</span>` : ''}</div>`;
    html += statGrid(P);
    html += `<div class="quick">
      <button class="act primary" type="button" data-act="gov"><span><span class="t">Budget & taxes</span><span class="d">Spend, tax, borrow</span></span></button>
      <button class="act" type="button" data-act="policies"><span><span class="t">Policies</span><span class="d">${Object.keys(P.policies).length} active</span></span></button>
      <button class="act" type="button" data-act="blocs"><span><span class="t">Alliances & blocs</span><span class="d">NATO, EU, BRICS…</span></span></button>
      <button class="act" type="button" data-act="rank"><span><span class="t">World rankings</span><span class="d">Where you stand</span></span></button>
      <button class="act" type="button" data-act="overview"><span><span class="t">National trends</span><span class="d">Charts over time</span></span></button>
      <button class="act" type="button" data-act="news"><span><span class="t">World news</span><span class="d">What happened</span></span></button>
    </div>`;
    const wars = warsOf(s, P.id);
    if (wars.length) html += `<h3>Your wars</h3>${wars.map(warCard).join('')}`;
    if (occupied.length) html += `<h3>Occupied lands</h3><p class="note">${occupied.map((o) => name(o)).join(', ')}. Low stability may spark uprisings.</p>`;
    const friends = s.countries.filter((x) => x.alive && x.id !== P.id && (hasPact(s!, P.id, x.id) || defenders(s!, P.id, BLOC_DEFS).includes(x.id))).length;
    html += `<p class="note" style="margin-top:16px">${friends} countries are pledged to defend you. Tap any country on the map to see its dossier and act.</p>`;
  } else {
    const rel = getRel(s, s.player, id);
    const badges: string[] = [];
    const war = atWar(s, s.player, id);
    if (!c.alive) badges.push(`<span class="badge red">Occupied by ${esc(s.countries[c.owner].name)}</span>`);
    if (war) badges.push('<span class="badge red">At war with you</span>');
    if (hasPact(s, s.player, id)) badges.push('<span class="badge green">Defense pact</span>');
    else if (defenders(s, s.player, BLOC_DEFS).includes(id)) badges.push('<span class="badge green">Bloc ally</span>');
    if (hasTrade(s, s.player, id)) badges.push('<span class="badge green">Trade deal</span>');
    if (sanctions(s, s.player, id)) badges.push('<span class="badge red">You sanction them</span>');
    if (sanctions(s, id, s.player)) badges.push('<span class="badge red">They sanction you</span>');
    if (c.nukes) badges.push('<span class="badge">Nuclear power</span>');
    blocs.forEach((b) => badges.push(`<span class="badge">${esc(b)}</span>`));
    html += `<div class="badges">${badges.join('')}</div>`;
    html += `<div class="relbar"><div class="lbl"><span>Relations with you</span><b>${signed(rel, 0)} · ${relLabel(rel)}</b></div>
      <div class="track"><span class="pin" style="left:${(rel + 100) / 2}%"></span></div></div>`;
    html += statGrid(c);
    if (c.alive) {
      const acts = actionsFor(s, id);
      html += `<h3>Diplomacy <span class="muted" style="font-size:15px">· ${s.dp} points left</span></h3><div class="actions">${acts.map((a) => `
        <button class="act ${a.danger ? 'danger' : ''}" type="button" data-act="do" data-id="${a.id}" ${a.enabled ? '' : 'disabled'}>
          <span><span class="t">${esc(a.label)}</span><span class="d">${esc(a.enabled ? a.desc : a.reason ?? a.desc)}</span></span>
          <span class="c">${a.cost} DP</span>
        </button>`).join('')}</div>`;
    }
    const wars = warsOf(s, id);
    if (wars.length) html += `<h3>Wars</h3>${wars.map(warCard).join('')}`;
    if (occupied.length) html += `<h3>Occupied lands</h3><p class="note">${occupied.map((o) => name(o)).join(', ')}</p>`;
  }
  panel.innerHTML = html;
}

panel.addEventListener('click', (e) => {
  const b = (e.target as HTMLElement).closest<HTMLElement>('[data-act]');
  if (!b || !s) return;
  const act = b.dataset.act!;
  const war = b.dataset.war ? s.wars.find((w) => w.id === +b.dataset.war!) : undefined;
  switch (act) {
    case 'closepanel': panel.classList.remove('open'); return;
    case 'gov': showGovernment('budget'); return;
    case 'policies': showGovernment('policies'); return;
    case 'overview': showGovernment('overview'); return;
    case 'blocs': showBlocs(); return;
    case 'rank': showRankings('gdp'); return;
    case 'news': showNews(); return;
    case 'posture': if (war) { war.posture = b.dataset.p as War['posture']; persist(); renderPanel(); } return;
    case 'peace': if (war) {
      const r = withRng((rng) => offerPeace(s!, war, b.dataset.t as 'white', rng));
      toast(r.msg); afterChange();
    } return;
    case 'leavewar': if (war) { toast(leaveWar(s, war).msg); afterChange(); } return;
    case 'do': {
      const id = b.dataset.id!;
      if (id === 'war') { confirmWar(selected); return; }
      if (['cancelTrade', 'breakPact', 'sanction'].includes(id)) {
        confirmAction(id, selected);
        return;
      }
      const r = withRng((rng) => doAction(s!, id, selected, rng));
      toast(r.msg); afterChange();
      return;
    }
  }
});

function afterChange() {
  persist();
  renderTop();
  renderPanel();
  renderTicker();
  map.redraw();
}

function confirmAction(id: string, t: number) {
  const T = s!.countries[t];
  const text: Record<string, string> = {
    cancelTrade: `Cancel your trade deal with ${T.name}? Your economies will both lose some growth and relations will drop by 15.`,
    breakPact: `Break your defense pact with ${T.name}? Relations will drop by 30 and other allies will trust you less.`,
    sanction: `Impose sanctions on ${T.name}? Relations drop by 25, their friends will cool on you, and they may retaliate.`,
  };
  openModal(`<button class="x" data-close aria-label="Close">×</button><h2>Are you sure?</h2><p class="event-text">${esc(text[id])}</p>
    <div class="row-btns"><button class="btn red" id="yes" type="button">Yes, do it</button><button class="btn" data-close type="button">Cancel</button></div>`);
  modalBody().querySelector('#yes')!.addEventListener('click', () => {
    const r = withRng((rng) => doAction(s!, id, t, rng));
    closeModal(); toast(r.msg); afterChange();
  });
}

function confirmWar(t: number) {
  const st = s!;
  const T = st.countries[t], P = me();
  const { willDefend, atkAllies } = predictCoalitions(st, st.player, t);
  const theirs = power(T) * 1.25 + willDefend.reduce((x, d) => x + power(st.countries[d]) * 0.35, 0);
  const ours = power(P) + atkAllies.reduce((x, d) => x + power(st.countries[d]) * 0.35, 0);
  const ratio = ours / Math.max(theirs, 1);
  const verdict = ratio > 2 ? 'Your generals expect a quick victory.' : ratio > 1.2 ? 'Your generals expect to win, at a cost.' : ratio > 0.8 ? 'Your generals warn of a long, even fight.' : 'Your generals warn that you are likely to lose.';
  openModal(`<button class="x" data-close aria-label="Close">×</button>
    <h2>Declare war on ${esc(T.name)}?</h2>
    <p class="event-text">${verdict}</p>
    <div class="ledger">
      <div><span>Your strength</span><b>${Math.round(ours).toLocaleString('en-US')}</b></div>
      <div><span>Their strength</span><b>${Math.round(theirs).toLocaleString('en-US')}</b></div>
      <div><span>Odds</span><b class="${ratio > 1.2 ? 'up' : ratio < 0.8 ? 'down' : 'warn'}">${ratio.toFixed(2)}×</b></div>
      <div><span>Their nukes</span><b>${T.nukes || 'None'}</b></div>
    </div>
    <p>${willDefend.length ? `<b>Likely to defend ${esc(T.name)}:</b> ${willDefend.map((d) => name(st.countries[d])).join(', ')}` : `<b>No allies</b> are bound to defend ${esc(T.name)}.`}</p>
    ${atkAllies.length ? `<p><b>May join you:</b> ${atkAllies.map((d) => name(st.countries[d])).join(', ')}</p>` : ''}
    <p class="note">Every country will think less of you, especially ${esc(T.name)}'s friends. War weariness will erode your approval the longer it lasts.${T.nukes ? ' Nuclear powers cannot be annexed.' : ''}</p>
    <div class="row-btns"><button class="btn red" id="yes" type="button">Declare war · 2 DP</button><button class="btn" data-close type="button">Stand down</button></div>`);
  modalBody().querySelector('#yes')!.addEventListener('click', () => {
    const r = withRng((rng) => doAction(st, 'war', t, rng));
    closeModal();
    toast(r.msg);
    afterChange();
  });
}

/* ------------------------------ Map modes ------------------------------ */

const MODES: { id: MapMode; label: string }[] = [
  { id: 'political', label: 'Political' }, { id: 'relations', label: 'Relations' }, { id: 'alliances', label: 'Alliances' },
  { id: 'trade', label: 'Trade blocs' }, { id: 'economy', label: 'Wealth' }, { id: 'military', label: 'Military' },
];
function renderModes() {
  $('modes').innerHTML = MODES.map((m) => `<button type="button" role="tab" data-mode="${m.id}" aria-selected="${map.mode === m.id}">${m.label}</button>`).join('');
  renderLegend();
}
$('modes').addEventListener('click', (e) => {
  const b = (e.target as HTMLElement).closest<HTMLElement>('[data-mode]');
  if (!b) return;
  map.mode = b.dataset.mode as MapMode;
  renderModes();
  map.redraw();
});
function renderLegend() {
  const v = (n: string) => `var(--map-${n})`;
  const row = (color: string, label: string) => `<div class="row"><i style="background:${color}"></i>${esc(label)}</div>`;
  const bloc = (id: string) => { const d = BLOC_DEFS.find((x) => x.id === id)!; return row(d.color, d.short); };
  const L: Record<MapMode, string> = {
    political: row(v('me'), 'Your country') + `<div class="row"><i style="background:transparent;border:2px dashed ${'var(--map-war)'}"></i>At war with you</div>`,
    relations: row(v('good'), 'Friendly') + row(v('neutral'), 'Neutral') + row(v('bad'), 'Hostile') + row(v('war'), 'At war'),
    alliances: ['nato', 'csto', 'aes', 'gcc'].map(bloc).join('') + row(v('good'), 'Your other allies'),
    trade: ['eu', 'usmca', 'mercosur', 'asean', 'gcc', 'au', 'brics'].map(bloc).join(''),
    economy: row(v('seq4'), 'Over $40,000 a person') + row(v('seq3'), '$15,000–40,000') + row(v('seq2'), '$6,000–15,000') + row(v('seq1'), '$2,000–6,000') + row(v('seq0'), 'Under $2,000'),
    military: row(v('mil4'), 'Global power') + row(v('mil3'), 'Major') + row(v('mil2'), 'Regional') + row(v('mil1'), 'Modest') + row(v('mil0'), 'Minimal'),
  };
  $('legend').innerHTML = L[map.mode];
}

/* ------------------------------ Ticker & news ------------------------------ */

function renderTicker() {
  if (!s) { $('ticker').innerHTML = ''; return; }
  const items = s.news.filter((n) => n.month >= s!.month - 1).slice(-3).reverse();
  $('ticker').innerHTML = items.length
    ? items.map((n) => `<div class="k-${n.kind}">${esc(n.text)}</div>`).join('') + '<small>World news · tap for more</small>'
    : '';
}
$('ticker').addEventListener('click', () => showNews());

function showNews() {
  if (!s) return;
  const items = s.news.slice(-200).reverse();
  let last = -1;
  const lis = items.map((n) => {
    const head = n.month !== last ? `<li class="m">${shortMonth(n.month)}</li>` : '';
    last = n.month;
    return `${head}<li class="k-${n.kind}">${esc(n.text)}</li>`;
  }).join('');
  openModal(`<button class="x" data-close aria-label="Close">×</button><h2>World news</h2><ul class="news">${lis || '<li>Nothing has happened yet. Press Next month.</li>'}</ul>`);
}

/* ------------------------------ Government ------------------------------ */

type GovTab = 'budget' | 'policies' | 'overview';
const SLIDERS: { key: 'tax' | 'mil' | 'social' | 'infra' | 'research'; label: string; min: number; max: number; step: number; hint: string }[] = [
  { key: 'tax', label: 'Taxes (revenue, % of GDP)', min: 4, max: 60, step: 0.5, hint: 'More money, but slower growth and lower approval.' },
  { key: 'social', label: 'Health, education & welfare', min: 0, max: 35, step: 0.5, hint: 'The most popular spending there is.' },
  { key: 'mil', label: 'Military', min: 0, max: 40, step: 0.1, hint: 'Builds equipment and troops. Above 4% it slows the economy.' },
  { key: 'infra', label: 'Infrastructure', min: 0, max: 10, step: 0.1, hint: 'Roads, rail and power: lifts growth.' },
  { key: 'research', label: 'Research & innovation', min: 0, max: 6, step: 0.1, hint: 'Raises growth and technology over time.' },
];

function showGovernment(tab: GovTab) {
  if (!s) return;
  const P = me();
  const tabs = `<div class="tabs" role="tablist">${(['budget', 'policies', 'overview'] as GovTab[]).map((t) => `<button type="button" role="tab" data-tab="${t}" aria-selected="${t === tab}">${t === 'budget' ? 'Budget & taxes' : t === 'policies' ? 'Policies' : 'National trends'}</button>`).join('')}</div>`;
  let body = '';
  if (tab === 'budget') {
    body = `<div class="ledger" id="ledger"></div><p class="note" id="effects"></p>` + SLIDERS.map((sl) => {
      const val = sl.key === 'tax' ? P.tax : P.spend[sl.key];
      const max = Math.max(sl.max, Math.ceil(val));
      return `<div class="slider"><div class="top-row"><label for="sl-${sl.key}">${sl.label}</label><b id="v-${sl.key}"></b></div>
        <input id="sl-${sl.key}" type="range" min="${sl.min}" max="${max}" step="${sl.step}" value="${val}" data-k="${sl.key}">
        <div class="hint">${sl.hint} <span id="d-${sl.key}"></span></div></div>`;
    }).join('') + `<div class="row-btns"><button class="btn" type="button" id="resetBudget">Reset to starting budget</button></div>`;
  } else if (tab === 'policies') {
    body = POLICIES.filter((p) => !p.available || p.available(P) || P.policies[p.id] !== undefined).map((p) => {
      const on = P.policies[p.id] !== undefined;
      const fx = [p.growth ? `growth ${signed(p.growth)}` : '', p.approval ? `approval ${signed(p.approval, 0)}` : '', p.stability ? `stability ${signed(p.stability, 0)}` : '', p.cost ? `${p.cost > 0 ? 'costs' : 'raises'} ${Math.abs(p.cost)}% of GDP a year` : ''].filter(Boolean).join(' · ');
      return `<div class="pol"><div><b>${esc(p.name)}</b><div>${esc(p.about)}</div><div class="fx">${fx}${p.id === 'nuke' && on ? ` · ${Math.round(P.nukeProgress)}% complete` : ''}</div></div>
        <button type="button" class="${on ? 'on' : ''}" data-pol="${p.id}" ${!on && s!.dp < 1 ? 'disabled' : ''}>${on ? 'Repeal' : 'Enact · 1 DP'}</button></div>`;
    }).join('');
  } else {
    const h = s.history;
    const tile = (label: string, value: string, data: number[]) => `<div><span>${label}</span><b>${value}</b>${sparkline(data)}</div>`;
    const tradeCount = s.countries.filter((c) => c.alive && c.id !== P.id && hasTrade(s!, P.id, c.id)).length;
    body = `<div class="spark">
      ${tile('GDP', money(P.gdp), [...h.gdp])}
      ${tile('Approval', pct(P.approval, 0), [...h.approval])}
      ${tile('Stability', Math.round(P.stability).toString(), [...h.stability])}
      ${tile('Military power', Math.round(power(P)).toLocaleString('en-US'), [...h.power])}
    </div>
    <div class="ledger">
      <div><span>Interest rate</span><b>${pct(interestRate(P))}</b></div>
      <div><span>Technology</span><b>${P.tech.toFixed(2)}</b></div>
      <div><span>Trade deals</span><b>${tradeCount}</b></div>
      <div><span>Diplomacy income</span><b>+${dpIncome(s)}/mo</b></div>
      <div><span>War weariness</span><b class="${P.weariness > 5 ? 'down' : ''}">${P.weariness.toFixed(1)}</b></div>
      <div><span>Population growth</span><b>${signed(P.popGrowth)}%</b></div>
      <div><span>Wars won</span><b>${s.stats.warsWon}</b></div>
      <div><span>Elections won</span><b>${s.stats.elections}</b></div>
    </div>
    <p class="note">${P.nextElection >= 0 ? `Next election in ${P.nextElection - s.month} months. If it were held today you would have about a ${Math.round(electionOdds(s) * 100)}% chance of winning.` : `${esc(P.name)} holds no national elections. Keep stability above 25 to avoid a coup.`}</p>`;
  }
  const el = openModal(`<button class="x" data-close aria-label="Close">×</button><h2>${esc(P.name)} government</h2>${tabs}${body}`, { cls: 'wide', onClose: () => { renderTop(); renderPanel(); persist(); } });
  el.querySelectorAll<HTMLElement>('[data-tab]').forEach((b) => b.addEventListener('click', () => showGovernment(b.dataset.tab as GovTab)));
  if (tab === 'budget') {
    const update = () => {
      for (const sl of SLIDERS) {
        const val = sl.key === 'tax' ? P.tax : P.spend[sl.key];
        const base = P.base[sl.key];
        el.querySelector('#v-' + sl.key)!.textContent = `${val.toFixed(1)}% · ${money((P.gdp * val) / 100)}`;
        el.querySelector('#d-' + sl.key)!.textContent = Math.abs(val - base) > 0.05 ? `(${signed(val - base)} vs. start)` : '';
      }
      const b = budget(P);
      el.querySelector('#ledger')!.innerHTML = `
        <div><span>Revenue / year</span><b>${money(b.revenue)}</b></div>
        <div><span>Programs / year</span><b>${money(b.programs)}</b></div>
        <div><span>Interest / year</span><b>${money(b.interest)}</b></div>
        <div><span>Balance / year</span><b class="${b.balance >= 0 ? 'up' : 'down'}">${money(b.balance)} <small>${signed((b.balance / P.gdp) * 100)}%</small></b></div>`;
      const dt = P.tax - P.base.tax;
      const g = Math.max(-1.5, Math.min(1.5, (P.spend.infra - P.base.infra) * 0.25)) + Math.max(-1, Math.min(1.5, (P.spend.research - P.base.research) * 0.35)) - (dt > 0 ? dt * 0.12 : dt * 0.08) - Math.max(0, P.spend.mil - Math.max(4, P.base.mil)) * 0.08;
      const a = Math.max(-15, Math.min(12, (P.spend.social - P.base.social) * 2)) - (dt > 0 ? dt * 1.6 : dt * 1.0);
      el.querySelector('#effects')!.innerHTML = `Compared with the budget you inherited: growth <b class="${g >= 0 ? 'up' : 'down'}">${signed(g)} pts a year</b>, approval <b class="${a >= 0 ? 'up' : 'down'}">${signed(a, 0)} pts</b> over the coming months. Debt is ${pct((P.debt / P.gdp) * 100, 0)} of GDP; deficits add to it and raise interest rates.`;
    };
    el.querySelectorAll<HTMLInputElement>('input[type=range]').forEach((inp) => inp.addEventListener('input', () => {
      const k = inp.dataset.k as (typeof SLIDERS)[number]['key'];
      if (k === 'tax') P.tax = +inp.value; else P.spend[k] = +inp.value;
      update();
    }));
    el.querySelector('#resetBudget')!.addEventListener('click', () => {
      P.tax = P.base.tax; P.spend = { mil: P.base.mil, social: P.base.social, infra: P.base.infra, research: P.base.research };
      showGovernment('budget');
    });
    update();
  }
  if (tab === 'policies') {
    el.querySelectorAll<HTMLButtonElement>('[data-pol]').forEach((b) => b.addEventListener('click', () => {
      const id = b.dataset.pol!;
      if (P.policies[id] !== undefined) { delete P.policies[id]; if (id === 'nuke') P.nukeProgress = 0; toast('Policy repealed.'); }
      else if (s!.dp >= 1) { s!.dp -= 1; P.policies[id] = s!.month; toast('Policy enacted.'); }
      persist(); renderTop(); showGovernment('policies');
    }));
  }
}

/* ------------------------------ Rankings ------------------------------ */

type Metric = 'gdp' | 'gdppc' | 'pop' | 'power' | 'growth';
function showRankings(metric: Metric) {
  if (!s) return;
  const st = s;
  const M: Record<Metric, { label: string; f: (c: Country) => number; fmt: (c: Country) => string }> = {
    gdp: { label: 'GDP', f: (c) => c.gdp, fmt: (c) => money(c.gdp) },
    gdppc: { label: 'Per person', f: gdpPerCap, fmt: (c) => usd(gdpPerCap(c)) },
    pop: { label: 'Population', f: (c) => c.pop, fmt: (c) => people(c.pop) },
    power: { label: 'Military', f: power, fmt: (c) => Math.round(power(c)).toLocaleString('en-US') },
    growth: { label: 'Growth', f: (c) => c.growth, fmt: (c) => `${signed(c.growth)}%` },
  };
  const order = rankBy(st, M[metric].f);
  const myRank = order.indexOf(st.player);
  const rows = order.map((id, i) => ({ id, i })).filter(({ i }) => i < 50 || i === myRank);
  openModal(`<button class="x" data-close aria-label="Close">×</button><h2>World rankings</h2>
    <p class="note">You are #${myRank + 1} of ${order.length} by ${M[metric].label.toLowerCase()}.</p>
    <div class="tabs" role="tablist">${(Object.keys(M) as Metric[]).map((k) => `<button type="button" role="tab" data-m="${k}" aria-selected="${k === metric}">${M[k].label}</button>`).join('')}</div>
    <table><thead><tr><th class="r">#</th><th>Country</th><th class="r">${M[metric].label}</th></tr></thead><tbody>
    ${rows.map(({ id, i }) => `<tr data-c="${id}" class="${id === st.player ? 'mine' : ''}"><td class="r">${i + 1}</td><td>${name(st.countries[id])}</td><td class="r">${M[metric].fmt(st.countries[id])}</td></tr>`).join('')}
    </tbody></table>`);
  const el = modalBody();
  el.querySelectorAll<HTMLElement>('[data-m]').forEach((b) => b.addEventListener('click', () => showRankings(b.dataset.m as Metric)));
  el.querySelectorAll<HTMLElement>('tr[data-c]').forEach((r) => r.addEventListener('click', () => { closeModal(); select(+r.dataset.c!, true); }));
}

/* ------------------------------ Blocs ------------------------------ */

function showBlocs() {
  if (!s) return;
  const st = s;
  const cards = BLOC_DEFS.map((d) => {
    const x = blocStatus(st, d.id);
    const tags = [d.defensive ? 'mutual defense' : '', d.trade ? 'trade bonus' : ''].filter(Boolean).join(' · ');
    const btn = x.member
      ? `<button type="button" data-leave="${d.id}">Leave</button>`
      : `<button type="button" data-join="${d.id}" ${x.canJoin ? '' : 'disabled'}>Join · 3 DP</button>`;
    return `<div class="bloc"><div><span class="sw" style="background:${d.color}"></span><b>${esc(d.name)}</b>${x.member ? ' <span class="badge gold">Member</span>' : ''}</div>
      <p>${esc(d.about)} ${x.bloc.members.length} members${tags ? ` · ${tags}` : ''}. ${x.member ? `Average relations with members ${Math.round(x.avg)}.` : esc(x.reason ?? 'They would accept you.')}</p>${btn}</div>`;
  }).join('');
  const el = openModal(`<button class="x" data-close aria-label="Close">×</button><h2>Alliances & blocs</h2><p class="note">Defensive blocs drag members into each other's wars. Trade blocs speed up growth. You have ${st.dp} diplomatic points.</p>${cards}`, { cls: 'wide', onClose: () => afterChange() });
  el.querySelectorAll<HTMLElement>('[data-join]').forEach((b) => b.addEventListener('click', () => { toast(joinBloc(st, b.dataset.join!).msg); persist(); showBlocs(); }));
  el.querySelectorAll<HTMLElement>('[data-leave]').forEach((b) => b.addEventListener('click', () => { toast(leaveBloc(st, b.dataset.leave!).msg); persist(); showBlocs(); }));
}

/* ------------------------------ Events & game over ------------------------------ */

function showEvent(ev: PendingEvent) {
  const st = s!;
  const O = ev.other !== undefined ? st.countries[ev.other] : undefined;
  const html = `${O ? `<div class="event-other"><span class="flag">${flag(O.iso2)}</span>${esc(O.name)}</div>` : `<div class="event-other">${esc(monthName(st.month))}</div>`}
    <h2>${esc(ev.title)}</h2><p class="event-text">${esc(ev.text)}</p>
    <div class="opts">${ev.options.map((o, i) => `<button type="button" data-i="${i}" ${o.hint.startsWith('Impossible') ? 'disabled' : ''}><b>${esc(o.label)}</b>${o.hint ? `<span>${esc(o.hint)}</span>` : ''}</button>`).join('')}</div>`;
  const el = openModal(html, { dismissable: false });
  el.querySelectorAll<HTMLButtonElement>('[data-i]').forEach((b) => b.addEventListener('click', () => {
    const msg = withRng((rng) => resolveEvent(st, ev, +b.dataset.i!, rng));
    persist(); renderTop(); renderPanel(); renderTicker(); map.redraw();
    if (msg) {
      const r = openModal(`<h2>${esc(ev.title)}</h2><p class="event-text">${esc(msg)}</p><div class="row-btns"><button class="btn primary" type="button" id="cont" autofocus>Continue</button></div>`, { dismissable: false });
      r.querySelector('#cont')!.addEventListener('click', () => { closeModal(); flowEvents(); });
    } else { closeModal(); flowEvents(); }
  }));
}

function flowEvents() {
  if (!s) return;
  if (s.events.length) { stopAuto(); showEvent(s.events[0]); return; }
  if (s.gameOver) { stopAuto(); showGameOver(); }
}

function showGameOver() {
  const st = s!, P = me(), g = st.gameOver!;
  const start = st.history.gdp[0] ?? P.gdp;
  const el = openModal(`<div class="event-other"><span class="flag">${flag(P.iso2)}</span>${esc(P.name)} · ${esc(monthName(st.month))}</div>
    <h2>${esc(g.title)}</h2><p class="event-text">${esc(g.reason)}</p>
    <div class="ledger">
      <div><span>Months in power</span><b>${st.month}</b></div>
      <div><span>GDP change</span><b class="${P.gdp >= start ? 'up' : 'down'}">${signed(((P.gdp / start) - 1) * 100, 0)}%</b></div>
      <div><span>Wars won</span><b>${st.stats.warsWon}</b></div>
      <div><span>Countries annexed</span><b>${st.stats.annexed}</b></div>
    </div>
    <div class="row-btns">${g.title !== 'Conquered' ? '<button class="btn primary" type="button" id="succ">Continue as the next leader</button>' : ''}<button class="btn" type="button" id="newg">Start a new game</button></div>`, { dismissable: false });
  el.querySelector('#succ')?.addEventListener('click', () => { continueAsSuccessor(st); closeModal(); afterChange(); });
  el.querySelector('#newg')!.addEventListener('click', () => { clearLocal(); showStart(); });
}

/* ------------------------------ Turn flow ------------------------------ */

function nextMonth() {
  if (!s || s.gameOver || modalOpen()) return;
  if (s.events.length) { flowEvents(); return; }
  advanceMonth(s);
  persist();
  renderTop(); renderPanel(); renderTicker(); map.redraw();
  flowEvents();
}
function stopAuto() {
  clearInterval(autoTimer); autoTimer = 0;
  $('autoBtn').setAttribute('aria-pressed', 'false');
}
$('nextBtn').addEventListener('click', nextMonth);
$('autoBtn').addEventListener('click', () => {
  if (autoTimer) { stopAuto(); return; }
  $('autoBtn').setAttribute('aria-pressed', 'true');
  nextMonth();
  autoTimer = window.setInterval(() => { if (!modalOpen()) nextMonth(); }, 1300);
});
$('meBtn').addEventListener('click', () => { if (s) select(s.player, true); });
$('menuBtn').addEventListener('click', () => showMenu());
$('zIn').addEventListener('click', () => map.zoomBy(1.6));
$('zOut').addEventListener('click', () => map.zoomBy(1 / 1.6));
$('zHome').addEventListener('click', () => { if (s) map.zoomToCountry(s.player); else map.fitWorld(); });
document.addEventListener('keydown', (e) => {
  if (modalOpen() || (e.target as HTMLElement).closest('input, textarea')) return;
  if (e.key === 'n' || e.key === 'N') nextMonth();
  if (e.key === 'Escape') panel.classList.remove('open');
});

/* ------------------------------ Menu & help ------------------------------ */

const HELP = `<h2>How to play</h2>
  <p class="event-text">You lead a real country from January 2026. Each press of <b>Next month</b> moves the world forward one month.</p>
  <ul>
    <li><b>Tap any country</b> on the map for its dossier. Use diplomatic points (DP) for state visits, aid, trade deals, defense pacts, sanctions and war. You earn 2–4 DP a month.</li>
    <li><b>Budget & taxes</b>: raise spending on welfare to win approval, infrastructure and research for growth, the military for power. Deficits grow your debt and interest bill.</li>
    <li><b>Stay in power.</b> Democracies face elections, and the top bar shows your odds. Other systems must keep stability above 25 or risk a coup. Below 10, revolution looms.</li>
    <li><b>Wars</b> are fought automatically each month. Pick a posture and offer peace terms from your country panel. Win decisively to annex the loser or take reparations.</li>
    <li><b>Blocs</b> like NATO, the EU and BRICS can be joined or left. Defensive blocs pull members into each other's wars.</li>
    <li>Use the <b>map views</b> (Relations, Alliances, Wealth, Military) to plan. Press <b>N</b> for next month on a keyboard.</li>
  </ul>
  <p class="note">Starting figures are approximate 2025–2026 estimates (IMF, World Bank, UN, SIPRI) as known in mid-2026. After that, history is yours.</p>`;

function showMenu() {
  const el = openModal(`<button class="x" data-close aria-label="Close">×</button><h2>Menu</h2>
    <div class="opts">
      <button type="button" data-m="help"><b>How to play</b><span>Rules and tips</span></button>
      <button type="button" data-m="export" ${s ? '' : 'disabled'}><b>Copy save code</b><span>Your game saves in this browser automatically. Copy a code to move it elsewhere.</span></button>
      <button type="button" data-m="import"><b>Load a save code</b><span>Paste a code you copied earlier</span></button>
      <button type="button" data-m="new"><b>New game</b><span>Choose a different country</span></button>
    </div>`);
  el.querySelectorAll<HTMLElement>('[data-m]').forEach((b) => b.addEventListener('click', () => {
    const m = b.dataset.m;
    if (m === 'help') openModal(`<button class="x" data-close aria-label="Close">×</button>${HELP}`);
    if (m === 'export' && s) {
      const code = exportCode(s);
      const e2 = openModal(`<button class="x" data-close aria-label="Close">×</button><h2>Save code</h2><p class="note">Keep this text somewhere safe. Paste it into “Load a save code” to continue.</p><textarea readonly id="code">${esc(code)}</textarea><div class="row-btns"><button class="btn primary" type="button" id="copy">Copy</button></div>`);
      e2.querySelector('#copy')!.addEventListener('click', async () => {
        const ta = e2.querySelector('#code') as HTMLTextAreaElement;
        try { await navigator.clipboard.writeText(code); toast('Save code copied.'); } catch { ta.select(); toast('Select the text and copy it.'); }
      });
    }
    if (m === 'import') {
      const e2 = openModal(`<button class="x" data-close aria-label="Close">×</button><h2>Load a save code</h2><textarea id="code" placeholder="Paste your save code here"></textarea><div class="row-btns"><button class="btn primary" type="button" id="load">Load game</button></div>`);
      e2.querySelector('#load')!.addEventListener('click', () => {
        const g = importCode((e2.querySelector('#code') as HTMLTextAreaElement).value);
        if (!g) { toast('That code could not be read.'); return; }
        closeModal(); beginWith(g, false);
      });
    }
    if (m === 'new') {
      const e2 = openModal(`<button class="x" data-close aria-label="Close">×</button><h2>Start over?</h2><p class="event-text">Your current game will be lost unless you copied its save code.</p><div class="row-btns"><button class="btn red" type="button" id="yes">New game</button><button class="btn" type="button" data-close>Keep playing</button></div>`);
      e2.querySelector('#yes')!.addEventListener('click', () => { stopAuto(); showStart(); });
    }
  }));
}

/* ------------------------------ Start screen ------------------------------ */

function tierOf(st: GameState, c: Country) {
  const pr = rankBy(st, power).indexOf(c.id);
  if (c.stability < 35) return 'Fragile state';
  if (pr < 3) return 'Superpower';
  if (pr < 12) return 'Great power';
  if (pr < 35 || c.gdp > 400) return 'Regional power';
  return c.gdp > 40 ? 'Middle power' : 'Small state';
}

function showStart() {
  const preview = newGame('USA', 1); // a throwaway world for browsing
  const saved = loadLocal();
  const order = [...preview.countries].sort((a, b) => b.gdp - a.gdp);
  let pick = saved ? preview.countries.findIndex((c) => c.iso3 === saved.countries[saved.player].iso3) : 0;
  const el = openModal(`
    <div class="hero">
      <h1>Statecraft 2026</h1>
      <p class="lede">Rule any of ${order.length} countries from January 2026: real economies, alliances, rivalries and wars. Balance the budget, win elections, build alliances or conquer your neighbours.</p>
      ${saved ? `<button class="continue" type="button" id="cont"><b>Continue as ${flag(saved.countries[saved.player].iso2)} ${esc(saved.countries[saved.player].name)}</b><br><span class="muted">${esc(monthName(saved.month))}</span></button>` : ''}
      <div class="preview" id="pv"></div>
    </div>
    <div class="pick">
      <input type="search" id="q" placeholder="Search ${order.length} countries" aria-label="Search countries" autocomplete="off">
      <ul class="clist" id="cl"></ul>
    </div>`, { cls: 'start', dismissable: false });
  const pv = el.querySelector('#pv') as HTMLElement;
  const list = el.querySelector('#cl') as HTMLElement;
  const renderPreview = () => {
    const c = preview.countries[pick];
    const wars = warsOf(preview, c.id);
    const blocs = blocsOf(preview, c.id).map((b) => BLOC_DEFS.find((d) => d.id === b.id)!.short);
    const elec = c.nextElection >= 0 ? `First election: ${monthName(c.nextElection)}` : 'No elections: keep stability up to avoid a coup';
    pv.innerHTML = `<div class="dossier-head"><span class="flag">${flag(c.iso2)}</span><div><h2>${esc(c.name)}</h2><div class="sub">${tierOf(preview, c)} · ${GOV[c.gov]} · ${esc(c.capital)}</div></div></div>
      <div class="grid">
        <div><span>Population</span><b>${people(c.pop)}</b></div><div><span>GDP</span><b>${money(c.gdp)}</b></div>
        <div><span>Growth</span><b>${signed(c.growth)}%</b></div><div><span>Debt</span><b>${pct((c.debt / c.gdp) * 100, 0)} of GDP</b></div>
        <div><span>Military rank</span><b>#${rankBy(preview, power).indexOf(c.id) + 1}</b></div><div><span>Nuclear warheads</span><b>${c.nukes || 'None'}</b></div>
      </div>
      <p class="note" style="margin:0 0 10px">${blocs.length ? `Member of ${blocs.join(', ')}. ` : ''}${wars.length ? `<b class="down">At war: ${wars.map((w) => esc(w.name)).join(', ')}.</b> ` : ''}${elec}.</p>
      <button class="btn red" type="button" id="go" style="width:100%;font-size:18px">Rule ${esc(c.name)}</button>`;
    pv.querySelector('#go')!.addEventListener('click', () => beginWith(newGame(c.iso3), true));
  };
  const renderList = (q: string) => {
    const needle = q.trim().toLowerCase();
    const items = order.filter((c) => !needle || c.name.toLowerCase().includes(needle) || c.iso3.toLowerCase() === needle || c.capital.toLowerCase().includes(needle));
    list.innerHTML = items.map((c) => `<li><button type="button" data-c="${c.id}" aria-current="${c.id === pick}"><span class="flag">${flag(c.iso2)}</span><span><span class="nm">${esc(c.name)}</span><br><span class="tier">${tierOf(preview, c)}</span></span><span class="g">${money(c.gdp)}</span></button></li>`).join('') || '<li class="note" style="padding:12px">No country matches.</li>';
  };
  list.addEventListener('click', (e) => {
    const b = (e.target as HTMLElement).closest<HTMLElement>('[data-c]');
    if (!b) return;
    pick = +b.dataset.c!;
    list.querySelectorAll('[aria-current=true]').forEach((x) => x.setAttribute('aria-current', 'false'));
    b.setAttribute('aria-current', 'true');
    renderPreview();
    if (matchMedia('(max-width: 860px)').matches) pv.scrollIntoView({ behavior: 'smooth', block: 'start' });
  });
  (el.querySelector('#q') as HTMLInputElement).addEventListener('input', (e) => renderList((e.target as HTMLInputElement).value));
  el.querySelector('#cont')?.addEventListener('click', () => beginWith(saved!, false));
  renderList('');
  renderPreview();
}

function beginWith(g: GameState, fresh: boolean) {
  stopAuto();
  s = g;
  if (fresh) clearLocal();
  persist();
  closeModal();
  selected = -1;
  renderModes();
  renderTop(); renderTicker();
  select(s.player);
  map.zoomToCountry(s.player, false);
  if (!matchMedia('(min-width: 861px)').matches) panel.classList.remove('open');
  if (fresh) {
    const P = me();
    const wars = warsOf(s, P.id);
    const el = openModal(`<div class="event-other"><span class="flag">${flag(P.iso2)}</span>${esc(P.name)} · January 2026</div>
      <h2>You take office</h2>
      <p class="event-text">You now lead ${esc(P.name)}: ${people(P.pop)} people and an economy of ${money(P.gdp)}. ${wars.length ? `You inherit a war: ${wars.map((w) => esc(w.name)).join(', ')}.` : ''} ${P.nextElection >= 0 ? `Your first election is in ${P.nextElection} months.` : 'There are no elections, but the generals are watching.'}</p>
      <ul><li>Tap countries on the map to make deals, alliances, threats or war.</li><li>Open <b>Budget & taxes</b> from your dossier to set spending.</li><li>Press <b>Next month</b> to let time pass. Events will need your decisions.</li></ul>
      <div class="row-btns"><button class="btn primary" type="button" data-close autofocus>Begin</button></div>`, { onClose: () => flowEvents() });
    void el;
  } else flowEvents();
}

/* ------------------------------ Boot ------------------------------ */

function boot() {
  map = new MapView($('map') as HTMLCanvasElement, () => s, (id) => select(id));
  $('loading').remove();
  renderModes();
  const saved = loadLocal();
  if (saved && !location.hash.includes('new')) beginWith(saved, false);
  else showStart();
}
requestAnimationFrame(() => setTimeout(boot, 0));
