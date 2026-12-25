// Measures every bot type with the player stats at each table size, then checks how often playerType() names it.
// The Balanced lines are the source of TYPICAL in src/engine/stats.js. Sizes can be given: node test/types.mjs 5 8
import { runTable } from "../src/engine/tournament.js"
import { drawTypes, TYPES, BOTS } from "../src/engine/profiles.js"
import { rngFrom } from "../src/engine/cards.js"
import { countHand, emptyStats, addStats, statValue, playerType, TAG_HANDS } from "../src/engine/stats.js"

const args = process.argv.slice(2).map(Number), sizes = args.length ? args : [5, 6, 7], HANDS = 3500, types = Object.keys(TYPES), all = {}
for (const n of sizes) {
  const r = rngFrom("types" + n), runs = {}
  for (let i = 0; i < HANDS / n; i++) {
    const ty = drawTypes(n, r); ty[i % n] = types[i % types.length] // rare types need hands too
    const { results } = runTable({ key: `types${n}|${i}`, seats: ty.map((type, id) => ({ id, name: "", type })), stack: 200, sb: 1, bb: 2, ante: 2, hands: n, bots: BOTS }, {}, {}).st
    ty.forEach((t, s) => {
      const c = emptyStats()
      // Bot actions are marked as nobody's choice, so take the mark off to count them here.
      for (const h of results) countHand({ ...h, hist: h.hist.map((x) => ({ ...x, auto: false })) }, s, c)
      ;(runs[t] = runs[t] || []).push(c); (all[t] = all[t] || []).push(c)
    })
  }
  console.log(`\n${n} players`)
  for (const t of types) report(t, runs[t] || [], 250)
}
if (sizes.length > 1) { console.log(`\nAll sizes mixed, after ${TAG_HANDS} hands`); for (const t of types) { const r = rngFrom("mix" + t); report(t, (all[t] || []).map((c) => [r(), c]).sort((a, b) => a[0] - b[0]).map((x) => x[1]), TAG_HANDS) } }

function report(t, runs, size) {
  const s = runs.reduce(addStats, emptyStats()), got = {}; let c = emptyStats(), m = 0
  // A tag needs TAG_HANDS, so smaller samples are passed off as big enough.
  for (const x of runs) { addStats(c, x); if (c.hands >= size) { const k = playerType({ ...c, hands: TAG_HANDS }); got[k] = (got[k] || 0) + 1; m++; c = emptyStats() } }
  console.log(`  ${TYPES[t].name.padEnd(20)} ` + ["vpip", "pfr", "three", "limp", "afq"].map((k) => `${k} ${(100 * (statValue(s, k) || 0)).toFixed(1).padStart(4)}`).join("  ")
    + "   tagged " + (Object.entries(got).sort((a, b) => b[1] - a[1]).map(([k, v]) => `${TYPES[k].name} ${Math.round((v / m) * 100)}%`).join(", ") || "-"))
}
