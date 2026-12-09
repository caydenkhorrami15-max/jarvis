import { geoGraticule10, geoNaturalEarth1, geoPath } from 'd3-geo';
import type { Polygon, MultiPolygon } from 'geojson';
import { loadWorld } from './geo';
import { BLOC_DEFS } from '../data/blocs';
import type { GameState } from '../game/types';
import { atWar, defenders, gdpPerCap, getRel, hasPact, power } from '../game/util';

export type MapMode = 'political' | 'relations' | 'alliances' | 'trade' | 'economy' | 'military';

interface Shape { path: Path2D; country: number; territory: boolean; box: [number, number, number, number] }

const BASE_W = 1000;

export class MapView {
  private ctx: CanvasRenderingContext2D;
  private hit = document.createElement('canvas').getContext('2d')!;
  private shapes: Shape[] = [];
  private borders = new Path2D();
  private sphere = new Path2D();
  private graticule = new Path2D();
  private anchor: [number, number][] = [];
  private labelBox: [number, number][] = [];
  private mainBox: ([number, number, number, number] | null)[] = [];
  private colorIdx: number[] = [];
  private marker: boolean[];
  private dpr = 1;
  private W = 0; private H = 0; private baseH = 520;
  private k = 1; private x = 0; private y = 0;
  private dirty = true;
  private pointers = new Map<number, { x: number; y: number }>();
  private down: { x: number; y: number; t: number; moved: boolean } | null = null;
  private pinch: { d: number; k: number; mx: number; my: number; x: number; y: number } | null = null;
  private colors: Record<string, string> = {};
  private anim: number | null = null;
  selected = -1;
  mode: MapMode = 'political';

  constructor(private canvas: HTMLCanvasElement, private getState: () => GameState | null, private onSelect: (c: number) => void) {
    this.ctx = canvas.getContext('2d')!;
    const world = loadWorld();
    this.marker = world.marker;
    const proj = geoNaturalEarth1().fitWidth(BASE_W, { type: 'Sphere' });
    const pathGen = geoPath(proj);
    const [[, y0], [, y1]] = pathGen.bounds({ type: 'Sphere' });
    this.baseH = y1 - y0;
    this.sphere = new Path2D(pathGen({ type: 'Sphere' }) ?? '');
    this.graticule = new Path2D(pathGen(geoGraticule10()) ?? '');
    const n = world.anchor.length;
    const bestArea = new Array(n).fill(0);
    this.labelBox = new Array(n).fill([0, 0]);
    this.mainBox = new Array(n).fill(null);
    for (const f of world.features) {
      const d = pathGen(f.feature);
      if (!d) continue;
      const p = new Path2D(d);
      const [[bx0, by0], [bx1, by1]] = pathGen.bounds(f.feature);
      this.shapes.push({ path: p, country: f.country, territory: f.territory, box: [bx0, by0, bx1, by1] });
      this.borders.addPath(p);
      if (f.country < 0 || f.territory) continue;
      const g = f.feature.geometry;
      const polys = g.type === 'Polygon' ? [g as Polygon] : g.type === 'MultiPolygon' ? (g as MultiPolygon).coordinates.map((c) => ({ type: 'Polygon', coordinates: c }) as Polygon) : [];
      for (const poly of polys) {
        const a = pathGen.area(poly);
        if (a > bestArea[f.country]) {
          bestArea[f.country] = a;
          const [[a0, b0], [a1, b1]] = pathGen.bounds(poly);
          this.labelBox[f.country] = [a1 - a0, b1 - b0];
          this.mainBox[f.country] = [a0, b0, a1, b1];
        }
      }
    }
    this.anchor = world.anchor.map((ll) => (proj(ll) ?? [0, 0]) as [number, number]);
    // Main labels sit in the middle of the largest polygon's bounding box when the centroid is odd (e.g. wide countries).
    this.colorIdx = this.colorGraph(world.adj);
    this.readColors();
    this.bind();
    new ResizeObserver(() => this.resize()).observe(canvas);
    const mo = new MutationObserver(() => { this.readColors(); this.redraw(); });
    mo.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
    matchMedia('(prefers-color-scheme: dark)').addEventListener('change', () => { this.readColors(); this.redraw(); });
    this.resize();
    const loop = () => { if (this.dirty) { this.dirty = false; this.draw(); } requestAnimationFrame(loop); };
    requestAnimationFrame(loop);
  }

  private colorGraph(adj: number[][]): number[] {
    const n = adj.length, K = 8;
    const order = [...adj.keys()].sort((a, b) => adj[b].length - adj[a].length);
    const out = new Array(n).fill(-1);
    for (const i of order) {
      const used = new Set(adj[i].map((j) => out[j]));
      let c = (i * 7) % K;
      for (let t = 0; t < K && used.has(c); t++) c = (c + 1) % K;
      out[i] = c;
    }
    return out;
  }

  readColors() {
    // Custom properties come back unresolved (light-dark(...)), so resolve each through a probe element.
    const probe = document.createElement('span');
    probe.style.display = 'none';
    document.body.appendChild(probe);
    for (const k of ['ocean', 'space', 'grat', 'border', 'label', 'halo', 'me', 'me-edge', 'war', 'sel', 'disputed', 'neutral', 'good', 'bad', 'seq0', 'seq1', 'seq2', 'seq3', 'seq4', 'mil0', 'mil1', 'mil2', 'mil3', 'mil4', 'p0', 'p1', 'p2', 'p3', 'p4', 'p5', 'p6', 'p7']) {
      probe.style.color = '';
      probe.style.color = `var(--map-${k})`;
      this.colors[k] = getComputedStyle(probe).color || '#999';
    }
    probe.remove();
  }

  redraw() { this.dirty = true; }

  private resize() {
    const r = this.canvas.getBoundingClientRect();
    this.dpr = Math.min(window.devicePixelRatio || 1, 2.5);
    const first = this.W === 0;
    this.W = r.width; this.H = r.height;
    this.canvas.width = Math.round(r.width * this.dpr);
    this.canvas.height = Math.round(r.height * this.dpr);
    if (first) this.fitWorld(); else this.clampView();
    this.redraw();
  }

  private minK() { return Math.min(this.W / BASE_W, this.H / this.baseH) * 0.92; }

  fitWorld() {
    this.k = Math.max(this.minK(), this.W / BASE_W);
    this.x = (this.W - BASE_W * this.k) / 2;
    this.y = (this.H - this.baseH * this.k) / 2;
    this.clampView();
    this.redraw();
  }

  zoomToCountry(c: number, animate = true) {
    const st = this.getState();
    // Frame the main landmass, plus any lands this country has annexed.
    let b = this.mainBox[c] ?? null;
    // Shapes that wrap past the date line (Russia, Fiji) span the whole map: frame their centre instead.
    if (b && b[2] - b[0] > 600) { const a = this.anchor[c]; b = [a[0] - 230, a[1] - 95, a[0] + 230, a[1] + 95]; }
    if (st) {
      for (const o of st.countries) {
        if (o.id === c || o.owner !== c || !this.mainBox[o.id]) continue;
        const m = this.mainBox[o.id]!;
        b = b ? [Math.min(b[0], m[0]), Math.min(b[1], m[1]), Math.max(b[2], m[2]), Math.max(b[3], m[3])] : m;
      }
    }
    if (!b) { const a = this.anchor[c]; if (!a) return; b = [a[0] - 3, a[1] - 3, a[0] + 3, a[1] + 3]; }
    const bw = Math.max(b[2] - b[0], 5), bh = Math.max(b[3] - b[1], 5);
    const pad = bw > 200 || bh > 120 ? 1.25 : bw > 60 ? 1.8 : 2.6;
    const k = Math.min(Math.max(Math.min(this.W / (bw * pad), this.H / (bh * pad)), this.minK()), 40);
    const cx = (b[0] + b[2]) / 2, cy = (b[1] + b[3]) / 2;
    this.animateTo(k, this.W / 2 - cx * k, this.H / 2 - cy * k, animate);
  }

  zoomBy(f: number) {
    const k = Math.min(Math.max(this.k * f, this.minK()), 60);
    const cx = this.W / 2, cy = this.H / 2;
    this.animateTo(k, cx - ((cx - this.x) / this.k) * k, cy - ((cy - this.y) / this.k) * k, true);
  }

  private animateTo(k: number, x: number, y: number, animate: boolean) {
    if (this.anim) cancelAnimationFrame(this.anim);
    const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (!animate || reduce) { this.k = k; this.x = x; this.y = y; this.clampView(); this.redraw(); return; }
    const k0 = this.k, x0 = this.x, y0 = this.y, t0 = performance.now(), dur = 450;
    const step = (t: number) => {
      const p = Math.min(1, (t - t0) / dur), e = 1 - Math.pow(1 - p, 3);
      this.k = k0 + (k - k0) * e; this.x = x0 + (x - x0) * e; this.y = y0 + (y - y0) * e;
      this.clampView(); this.redraw();
      if (p < 1) this.anim = requestAnimationFrame(step); else this.anim = null;
    };
    this.anim = requestAnimationFrame(step);
  }

  private clampView() {
    const w = BASE_W * this.k, h = this.baseH * this.k;
    const mx = this.W * 0.2, my = this.H * 0.12;
    this.x = w < this.W ? (this.W - w) / 2 : Math.min(mx, Math.max(this.W - w - mx, this.x));
    this.y = h < this.H ? (this.H - h) / 2 : Math.min(my, Math.max(this.H - h - my, this.y));
  }

  private bind() {
    const c = this.canvas;
    c.addEventListener('pointerdown', (e) => {
      c.setPointerCapture(e.pointerId);
      this.pointers.set(e.pointerId, { x: e.offsetX, y: e.offsetY });
      if (this.pointers.size === 1) this.down = { x: e.offsetX, y: e.offsetY, t: performance.now(), moved: false };
      if (this.pointers.size === 2) {
        const [a, b] = [...this.pointers.values()];
        this.pinch = { d: Math.hypot(a.x - b.x, a.y - b.y), k: this.k, mx: (a.x + b.x) / 2, my: (a.y + b.y) / 2, x: this.x, y: this.y };
        if (this.down) this.down.moved = true;
      }
    });
    c.addEventListener('pointermove', (e) => {
      const prev = this.pointers.get(e.pointerId);
      if (!prev) return;
      const cur = { x: e.offsetX, y: e.offsetY };
      this.pointers.set(e.pointerId, cur);
      if (this.pointers.size === 2 && this.pinch) {
        const [a, b] = [...this.pointers.values()];
        const d = Math.hypot(a.x - b.x, a.y - b.y);
        const k = Math.min(Math.max(this.pinch.k * (d / this.pinch.d), this.minK()), 60);
        const mx = (a.x + b.x) / 2, my = (a.y + b.y) / 2;
        const bx = (this.pinch.mx - this.pinch.x) / this.pinch.k, by = (this.pinch.my - this.pinch.y) / this.pinch.k;
        this.k = k; this.x = mx - bx * k; this.y = my - by * k;
        this.clampView(); this.redraw();
        return;
      }
      if (this.down && Math.hypot(cur.x - this.down.x, cur.y - this.down.y) > 6) this.down.moved = true;
      if (this.down?.moved) { this.x += cur.x - prev.x; this.y += cur.y - prev.y; this.clampView(); this.redraw(); }
    });
    const up = (e: PointerEvent) => {
      this.pointers.delete(e.pointerId);
      if (this.pointers.size < 2) this.pinch = null;
      if (this.pointers.size === 0 && this.down) {
        if (!this.down.moved && performance.now() - this.down.t < 600) this.tap(e.offsetX, e.offsetY);
        this.down = null;
      }
    };
    c.addEventListener('pointerup', up);
    c.addEventListener('pointercancel', (e) => { this.pointers.delete(e.pointerId); this.down = null; this.pinch = null; });
    c.addEventListener('wheel', (e) => {
      e.preventDefault();
      const f = Math.pow(1.0018, -e.deltaY * (e.deltaMode === 1 ? 30 : 1));
      const k = Math.min(Math.max(this.k * f, this.minK()), 60);
      this.x = e.offsetX - ((e.offsetX - this.x) / this.k) * k;
      this.y = e.offsetY - ((e.offsetY - this.y) / this.k) * k;
      this.k = k; this.clampView(); this.redraw();
    }, { passive: false });
    c.addEventListener('dblclick', (e) => {
      const k = Math.min(this.k * 2, 60);
      this.animateTo(k, e.offsetX - ((e.offsetX - this.x) / this.k) * k, e.offsetY - ((e.offsetY - this.y) / this.k) * k, true);
    });
  }

  private tap(sx: number, sy: number) {
    const hit = this.pick(sx, sy);
    if (hit >= 0) {
      const s = this.getState();
      const owner = s ? s.countries[hit].owner : hit;
      this.onSelect(s && !s.countries[hit].alive ? owner : hit);
    }
  }

  pick(sx: number, sy: number): number {
    // Markers first (tiny states)
    let best = -1, bd = 14;
    this.anchor.forEach((a, i) => {
      if (!this.marker[i]) return;
      const d = Math.hypot(a[0] * this.k + this.x - sx, a[1] * this.k + this.y - sy);
      if (d < bd) { bd = d; best = i; }
    });
    if (best >= 0) return best;
    const bx = (sx - this.x) / this.k, by = (sy - this.y) / this.k;
    for (const sh of this.shapes) {
      if (sh.country < 0) continue;
      const b = sh.box;
      if (bx < b[0] || bx > b[2] || by < b[1] || by > b[3]) continue;
      if (this.hit.isPointInPath(sh.path, bx, by)) return sh.country;
    }
    return -1;
  }

  private fillFor(s: GameState, id: number): string {
    const C = this.colors;
    const c = s.countries[id];
    const o = c.owner;
    const me = s.player;
    switch (this.mode) {
      case 'political':
        return o === me ? C.me : C[`p${this.colorIdx[o]}`];
      case 'relations': {
        if (o === me) return C.me;
        if (atWar(s, me, o)) return C.war;
        const r = getRel(s, me, o);
        return mix(C.neutral, r >= 0 ? C.good : C.bad, Math.min(1, Math.abs(r) / 90));
      }
      case 'alliances': {
        const ally = defenders(s, me, BLOC_DEFS).includes(o) || hasPact(s, me, o);
        if (o === me) return C.me;
        for (const id2 of ['nato', 'csto', 'aes', 'gcc']) {
          const b = s.blocs.find((x) => x.id === id2)!;
          if (b.members.includes(o)) return BLOC_DEFS.find((d) => d.id === id2)!.color;
        }
        if (ally) return C.good;
        return C.neutral;
      }
      case 'trade': {
        if (o === me) return C.me;
        for (const id2 of ['eu', 'usmca', 'mercosur', 'asean', 'gcc', 'au', 'brics']) {
          const b = s.blocs.find((x) => x.id === id2)!;
          if (b.members.includes(o)) return BLOC_DEFS.find((d) => d.id === id2)!.color;
        }
        return C.neutral;
      }
      case 'economy': {
        const g = gdpPerCap(s.countries[o]);
        const t = g < 2000 ? 0 : g < 6000 ? 1 : g < 15000 ? 2 : g < 40000 ? 3 : 4;
        return C[`seq${t}`];
      }
      case 'military': {
        const p = power(s.countries[o]);
        const t = p < 30 ? 0 : p < 150 ? 1 : p < 600 ? 2 : p < 2000 ? 3 : 4;
        return C[`mil${t}`];
      }
    }
  }

  private draw() {
    const { ctx, dpr, k, x, y, colors: C } = this;
    const s = this.getState();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.fillStyle = C.space;
    ctx.fillRect(0, 0, this.canvas.width, this.canvas.height);
    ctx.setTransform(dpr * k, 0, 0, dpr * k, dpr * x, dpr * y);
    ctx.fillStyle = C.ocean;
    ctx.fill(this.sphere);
    ctx.strokeStyle = C.grat;
    ctx.lineWidth = 0.7 / k;
    ctx.stroke(this.graticule);
    const vb = [-x / k, -y / k, (this.W - x) / k, (this.H - y) / k];
    const visible = (b: number[]) => !(b[2] < vb[0] || b[0] > vb[2] || b[3] < vb[1] || b[1] > vb[3]);
    for (const sh of this.shapes) {
      if (!visible(sh.box)) continue;
      ctx.fillStyle = sh.country < 0 || !s ? C.disputed : this.fillFor(s, sh.country);
      ctx.fill(sh.path);
    }
    ctx.strokeStyle = C.border;
    ctx.lineWidth = 0.55 / k;
    ctx.stroke(this.borders);
    if (s) {
      // Player realm and enemies
      const me = s.player;
      ctx.lineJoin = 'round';
      for (const sh of this.shapes) {
        if (sh.country < 0 || !visible(sh.box)) continue;
        const o = s.countries[sh.country].owner;
        if (o === me) { ctx.strokeStyle = C['me-edge']; ctx.lineWidth = 1.6 / k; ctx.stroke(sh.path); }
        else if (atWar(s, me, o)) { ctx.strokeStyle = C.war; ctx.lineWidth = 1.6 / k; ctx.setLineDash([4 / k, 3 / k]); ctx.stroke(sh.path); ctx.setLineDash([]); }
      }
      if (this.selected >= 0) {
        const sel = this.selected;
        ctx.strokeStyle = C.sel;
        ctx.lineWidth = 2.4 / k;
        for (const sh of this.shapes) if (sh.country >= 0 && s.countries[sh.country].owner === sel) ctx.stroke(sh.path);
      }
      // Markers for tiny states
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      this.anchor.forEach((a, i) => {
        if (!this.marker[i]) return;
        const sx = a[0] * k + x, sy = a[1] * k + y;
        if (sx < -10 || sy < -10 || sx > this.W + 10 || sy > this.H + 10) return;
        const r = i === this.selected ? 6 : 4;
        ctx.beginPath(); ctx.arc(sx, sy, r, 0, Math.PI * 2);
        ctx.fillStyle = this.fillFor(s, i); ctx.fill();
        ctx.lineWidth = i === this.selected || s.countries[i].owner === me ? 2 : 1;
        ctx.strokeStyle = i === this.selected ? C.sel : s.countries[i].owner === me ? C['me-edge'] : C.border;
        ctx.stroke();
      });
      this.drawLabels(s);
    }
  }

  private drawLabels(s: GameState) {
    const { ctx, k, x, y, colors: C } = this;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.lineJoin = 'round';
    const placed: [number, number, number, number][] = [];
    const order = s.countries.filter((c) => c.alive).sort((a, b) => (b.id === s.player ? 1 : 0) - (a.id === s.player ? 1 : 0) || this.labelBox[b.id][0] - this.labelBox[a.id][0]);
    for (const c of order) {
      const [bw] = this.labelBox[c.id];
      const isMe = c.id === s.player, isSel = c.id === this.selected;
      const w = bw * k;
      if (w < 34 && !isSel && !(isMe && w > 14)) continue;
      const size = Math.max(10, Math.min(isMe ? 17 : 15, w / 7));
      ctx.font = `${isMe || isSel ? 700 : 600} ${size}px "Barlow Condensed", "Arial Narrow", sans-serif`;
      const label = w < 70 && c.name.length > 12 ? c.iso3 : c.name;
      const tw = ctx.measureText(label).width;
      if (tw > w * 1.05 && !isSel && !isMe) continue;
      const a = this.anchor[c.id];
      const sx = a[0] * k + x, sy = a[1] * k + y + (this.marker[c.id] ? -12 : 0);
      if (sx < -50 || sy < -20 || sx > this.W + 50 || sy > this.H + 20) continue;
      const box: [number, number, number, number] = [sx - tw / 2 - 2, sy - size / 2, sx + tw / 2 + 2, sy + size / 2];
      if (!isMe && !isSel && placed.some((p) => !(box[2] < p[0] || box[0] > p[2] || box[3] < p[1] || box[1] > p[3]))) continue;
      placed.push(box);
      ctx.lineWidth = 3;
      ctx.strokeStyle = C.halo;
      ctx.strokeText(label, sx, sy);
      ctx.fillStyle = C.label;
      ctx.fillText(label, sx, sy);
    }
  }
}

function hex(c: string): [number, number, number] {
  const rgb = c.match(/rgba?\(\s*([\d.]+)[ ,]+([\d.]+)[ ,]+([\d.]+)/);
  if (rgb) return [+rgb[1], +rgb[2], +rgb[3]];
  const m = c.replace('#', '');
  const v = m.length === 3 ? m.split('').map((ch) => ch + ch).join('') : m;
  return [parseInt(v.slice(0, 2), 16), parseInt(v.slice(2, 4), 16), parseInt(v.slice(4, 6), 16)];
}
function mix(a: string, b: string, t: number) {
  const A = hex(a), B = hex(b);
  return `rgb(${A.map((v, i) => Math.round(v + (B[i] - v) * t)).join(',')})`;
}
