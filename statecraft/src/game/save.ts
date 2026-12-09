import type { GameState } from './types';

const KEY = 'statecraft2026.save';

export function saveLocal(s: GameState): boolean {
  try { localStorage.setItem(KEY, JSON.stringify(s)); return true; } catch { return false; }
}
export function loadLocal(): GameState | null {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return null;
    const s = JSON.parse(raw) as GameState;
    return s && s.version === 1 ? s : null;
  } catch { return null; }
}
export function clearLocal() { try { localStorage.removeItem(KEY); } catch { /* storage unavailable */ } }

export function exportCode(s: GameState): string {
  const bytes = new TextEncoder().encode(JSON.stringify(s));
  let bin = '';
  for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(bin);
}
export function importCode(code: string): GameState | null {
  try {
    const bin = atob(code.trim());
    const bytes = Uint8Array.from(bin, (ch) => ch.charCodeAt(0));
    const s = JSON.parse(new TextDecoder().decode(bytes)) as GameState;
    return s && s.version === 1 && Array.isArray(s.countries) ? s : null;
  } catch { return null; }
}
