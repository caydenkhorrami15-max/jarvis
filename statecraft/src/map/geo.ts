import topoJson from 'world-atlas/countries-50m.json';
import { feature, neighbors } from 'topojson-client';
import { geoArea, geoBounds, geoCentroid } from 'd3-geo';
import type { Feature, Geometry, MultiPolygon, Polygon } from 'geojson';
import type { GeometryCollection, Topology } from 'topojson-specification';
import { COUNTRY_DEFS, DISPUTED, MARKERS, TERRITORY_OWNER } from '../data/countries';

export interface MapFeature {
  feature: Feature<Geometry>;
  /** Country index whose land this is, -1 for disputed or unused land. */
  country: number;
  territory: boolean;
}

export interface WorldGeo {
  features: MapFeature[];
  /** Countries sharing a land border. */
  adj: number[][];
  /** Countries close enough by sea to reach without global power projection. */
  near: number[][];
  /** Label anchor (lon, lat) per country. */
  anchor: [number, number][];
  /** True when the country is too small to see and gets a marker dot. */
  marker: boolean[];
}

let cached: WorldGeo | null = null;

export function loadWorld(): WorldGeo {
  if (cached) return cached;
  const topo = topoJson as unknown as Topology;
  const obj = topo.objects.countries as GeometryCollection<{ name: string }>;
  const byNum = new Map<string, number>();
  const byIso = new Map<string, number>();
  COUNTRY_DEFS.forEach((d, i) => { byNum.set(d.num, i); byIso.set(d.iso3, i); });

  const owners: { country: number; territory: boolean }[] = obj.geometries.map((g) => {
    const id = g.id === undefined ? undefined : String(g.id);
    const name = (g.properties as { name?: string } | undefined)?.name ?? '';
    const key = id ?? name;
    if (id === '010') return { country: -2, territory: false }; // Antarctica: not drawn
    if (DISPUTED.has(key) || DISPUTED.has(name)) return { country: -1, territory: false };
    if (id !== undefined && byNum.has(id)) return { country: byNum.get(id)!, territory: false };
    const sov = TERRITORY_OWNER[key] ?? TERRITORY_OWNER[name];
    if (sov && byIso.has(sov)) return { country: byIso.get(sov)!, territory: name !== 'Kosovo' && name !== 'Somaliland' };
    if (id === '036') return { country: byIso.get('AUS')!, territory: true }; // Ashmore and Cartier
    return { country: -1, territory: false };
  });

  const features: MapFeature[] = [];
  obj.geometries.forEach((g, i) => {
    if (owners[i].country === -2) return;
    const f = feature(topo, g) as Feature<Geometry>;
    features.push({ feature: f, country: owners[i].country, territory: owners[i].territory });
  });

  const n = COUNTRY_DEFS.length;
  const adjSets = Array.from({ length: n }, () => new Set<number>());
  const nb = neighbors(obj.geometries as never);
  nb.forEach((list, i) => {
    const a = owners[i].country;
    if (a < 0) return;
    for (const j of list) {
      const b = owners[j].country;
      if (b < 0 || b === a) continue;
      adjSets[a].add(b); adjSets[b].add(a);
    }
  });

  // Largest home polygon per country: label anchor and "near" box.
  const anchor: [number, number][] = COUNTRY_DEFS.map((d) => MARKERS[d.iso3] ?? [0, 0]);
  const boxes: ([[number, number], [number, number]] | null)[] = new Array(n).fill(null);
  const area: number[] = new Array(n).fill(0);
  for (const mf of features) {
    if (mf.country < 0 || mf.territory) continue;
    const g = mf.feature.geometry;
    const polys: Polygon[] = g.type === 'Polygon' ? [g as Polygon]
      : g.type === 'MultiPolygon' ? (g as MultiPolygon).coordinates.map((c) => ({ type: 'Polygon', coordinates: c }) as Polygon) : [];
    for (const p of polys) {
      const a = geoArea(p);
      if (a > area[mf.country]) {
        area[mf.country] = a;
        anchor[mf.country] = geoCentroid(p) as [number, number];
        boxes[mf.country] = geoBounds(p) as [[number, number], [number, number]];
      }
    }
  }
  // Countries with no drawn shape (e.g. Tuvalu) get a box around their marker.
  COUNTRY_DEFS.forEach((_d, i) => {
    if (!boxes[i]) {
      const [x, y] = anchor[i];
      boxes[i] = [[x - 0.5, y - 0.5], [x + 0.5, y + 0.5]];
    }
  });
  const marker = COUNTRY_DEFS.map((d, i) => !!MARKERS[d.iso3] || area[i] < 2e-5);

  const nearSets = Array.from({ length: n }, () => new Set<number>());
  const GAP = 3.2; // degrees
  for (let a = 0; a < n; a++) {
    const A = boxes[a]!;
    for (let b = a + 1; b < n; b++) {
      const B = boxes[b]!;
      const dx = Math.max(0, B[0][0] - A[1][0], A[0][0] - B[1][0]);
      const dy = Math.max(0, B[0][1] - A[1][1], A[0][1] - B[1][1]);
      if (dx < GAP && dy < GAP) { nearSets[a].add(b); nearSets[b].add(a); }
    }
  }

  cached = {
    features,
    adj: adjSets.map((s) => [...s]),
    near: nearSets.map((s, i) => [...s].filter((j) => !adjSets[i].has(j))),
    anchor,
    marker,
  };
  return cached;
}
