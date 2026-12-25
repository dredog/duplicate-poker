// Measures what the Balanced bot does in whole tournaments and writes src/engine/baseline.js.
// Player feedback compares people with these numbers, so run it again after changing the bots or the charts:
//   npm run baseline
import { writeFileSync } from "node:fs"
import { compute, BOTS, BB, FULL } from "../src/engine/tournament.js"
import { emptyStats, countHand } from "../src/engine/stats.js"
import { emptyCoach, countBoard, TENDENCIES, SITS } from "../src/engine/coach.js"

const N = +process.argv[2] || 45, s = emptyStats(), c = emptyCoach()
for (let i = 0; i < N; i++) {
  const r = compute({ id: "b", seed: "baseline" + i, format: i % 3 ? "standard" : "three", stack: FULL, bb: BB, bots: BOTS }, {}, {})
  for (const o of r.orbits) {
    const rs = o.tables.map((t) => t.run.st.results)
    rs.flat().forEach((h) => h.hist.forEach((x) => { delete x.auto }))   // bots' moves are marked as nobody's choice
    o.tables.forEach((t, k) => t.spec.seats.forEach((p, seat) => {
      if (p.type !== "balanced") return
      rs[k].forEach((h, b) => { if (h.start[seat] > 0 && h.hist.some((x) => x.s === seat)) { countHand(h, seat, s); countBoard(c, h, seat, rs.filter((_, j) => j !== k).map((q) => q[b]), {}, BOTS, BB) } })
    }))
  }
}
const round = (x, n) => Math.round(x * n) / n, at = (k) => (TENDENCIES[k].src === "coach" ? c : s)[k]
const rates = Object.fromEntries(Object.keys(TENDENCIES).map((k) => [k, round(at(k)[0] / at(k)[1], 1000)]))
const sits = Object.fromEntries(Object.keys(SITS).map((k) => [k, round(c[k][1] / c[k][0], 10)]))
writeFileSync(new URL("../src/engine/baseline.js", import.meta.url), `// Made by scripts/make-baseline.mjs from ${s.hands} hands.
// How often the Balanced bot does each thing.
export const BASELINE = ${JSON.stringify(rates)}
// Big blinds a board it gains on the same cards elsewhere, by how the boards parted. These aren't zero: a player
// who stays to the end did so partly because the hand was going well.
export const USUAL = ${JSON.stringify(sits)}
`)
console.log(s.hands, "hands", rates, sits, Object.fromEntries(Object.keys(SITS).map((k) => [k, c[k][0]])))
console.log("charts", Object.fromEntries(["oLoose", "oTight", "dLoose", "dTight", "limp"].map((k) => [k, c[k].join(" of ")])))
