// Measures every bot type with the player stats, then checks how often playerType() names it after TAG_HANDS and 1,000 hands.
import { runTable } from "../src/engine/tournament.js"
import { drawTypes, TYPES, BOTS } from "../src/engine/profiles.js"
import { rngFrom } from "../src/engine/cards.js"
import { countHand, emptyStats, addStats, statValue, playerType, TAG_HANDS, STATS } from "../src/engine/stats.js"

const orbits = +process.argv[2] || 1500, r = rngFrom("types"), types = Object.keys(TYPES), runs = {}
for (let i = 0; i < orbits; i++) {
  const n = 5 + (i % 3), ty = drawTypes(n, r); ty[i % n] = types[i % types.length] // rare types need hands too
  const seats = ty.map((type, id) => ({ id, name: "", type }))
  const { results } = runTable({ key: "types" + i, seats, stack: 1000, sb: 5, bb: 10, ante: 10, hands: n, bots: BOTS }, {}, {}).st
  ty.forEach((t, s) => {
    const c = emptyStats()
    // Bot actions are marked as nobody's choice, so take the mark off to count them here.
    for (const h of results) countHand({ ...h, hist: h.hist.map((x) => ({ ...x, auto: false })) }, s, c)
    ;(runs[t] = runs[t] || []).push(c)
  })
}
const keys = STATS.flatMap((g) => g.items)
for (const t of types) {
  const all = (runs[t] || []).reduce(addStats, emptyStats())
  console.log(`\n${TYPES[t].name}, ${all.hands} hands\n  ` + keys.map((x) => { const v = statValue(all, x.key); return `${x.name} ${v == null ? "-" : x.kind ? v.toFixed(1) : Math.round(v * 100)}` }).join(", "))
  for (const size of [TAG_HANDS, 1000]) {
    const got = {}; let c = emptyStats(), m = 0
    for (const x of runs[t] || []) { addStats(c, x); if (c.hands >= size) { const k = playerType(c); got[k] = (got[k] || 0) + 1; m++; c = emptyStats() } }
    console.log(`  after ${size}: ` + Object.entries(got).sort((a, b) => b[1] - a[1]).map(([k, v]) => `${TYPES[k].name} ${Math.round((v / m) * 100)}%`).join(", "))
  }
}
