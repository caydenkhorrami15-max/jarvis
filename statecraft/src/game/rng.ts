/** Small seeded random generator (mulberry32) so games and tests are reproducible. */
export class Rng {
  constructor(public seed: number) {}
  next(): number {
    let t = (this.seed = (this.seed + 0x6d2b79f5) | 0);
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }
  range(a: number, b: number) { return a + (b - a) * this.next(); }
  int(a: number, b: number) { return Math.floor(this.range(a, b + 1)); }
  chance(p: number) { return this.next() < p; }
  pick<T>(arr: T[]): T { return arr[Math.floor(this.next() * arr.length)]; }
  /** Roughly normal, mean 0, sd 1. */
  gauss() { return (this.next() + this.next() + this.next() + this.next() - 2) * 1.732; }
  weighted<T>(items: T[], weight: (t: T) => number): T | undefined {
    const ws = items.map(weight);
    const total = ws.reduce((a, b) => a + Math.max(0, b), 0);
    if (total <= 0) return undefined;
    let r = this.next() * total;
    for (let i = 0; i < items.length; i++) {
      r -= Math.max(0, ws[i]);
      if (r <= 0) return items[i];
    }
    return items[items.length - 1];
  }
}
