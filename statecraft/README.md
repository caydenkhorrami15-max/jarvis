# Statecraft 2026

A turn-based geopolitical strategy game in the browser. Pick any of 197 countries and rule it from January 2026, one month at a time.

## Play

```bash
npm install
npm run dev      # http://localhost:5173
npm run build    # static site in dist/
npm test         # simulation and rules tests
```

Keyboard: **N** = next month, **Esc** = close.

## What's in it

- **World map** of every sovereign state (Natural Earth borders via `world-atlas`), with pan, pinch and wheel zoom, and six map views: political, relations, alliances, trade blocs, wealth, military.
- **2026 starting data** for 197 countries (`src/data/countries.ts`): population, GDP, growth, debt, military spending, troops, government type, oil exports, nuclear arsenals. Approximate 2025–2026 estimates from IMF, World Bank, UN, SIPRI and IISS as known in mid-2026.
- **Alliances and relations** (`src/data/blocs.ts`): NATO, EU, CSTO, BRICS, SCO, ASEAN, GCC, Arab League, AU, Mercosur, USMCA, the Sahel alliance, bilateral defense pacts, existing sanctions, known rivalries, and the war in progress at the start.
- **Economy**: taxes and four spending lines, deficits, debt and interest rates, inflation, unemployment, trade deals, sanctions, technology, policies (conscription, martial law, tariffs, a nuclear weapons program…).
- **Politics**: approval and stability; elections on real schedules for democracies; coups and revolutions elsewhere. Lose power and you can carry on as the next leader.
- **Diplomacy**: state visits, aid, trade deals, defense pacts, sanctions, denunciations, joining or leaving blocs (with vetoes).
- **War**: coalitions pulled in by alliances, monthly fighting based on military power, postures, peace terms, reparations, annexation and later uprisings.
- **AI countries** run their own economies, sign deals, hold elections, suffer coups, make offers to you and occasionally go to war.
- **30 random events** with choices: disasters, recessions, protests, scandals, cyberattacks, refugee crises, arms deals and more.
- Saves automatically in the browser, plus copy/paste save codes.

## Layout

```
src/data    starting world data (countries, blocs, relations)
src/game    simulation: economy, war, diplomacy, AI, events, turn loop, saves
src/map     geography (borders, neighbours) and the canvas map renderer
src/ui      formatting and modal helpers
src/main.ts interface: top bar, country dossier, screens
tests       long-run simulation and rules tests (vitest)
```
