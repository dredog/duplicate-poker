// Measures the Balanced bot's own stats against a normal field and writes src/engine/baseline.js.
// Player feedback compares people with these numbers, so run it again after changing the bots or the charts:
//   npm run baseline
import { writeFileSync } from "node:fs"
import { createOrbit, startHand, act } from "../src/engine/orbit.js"
import { decide } from "../src/engine/bots.js"
import { drawTypes } from "../src/engine/profiles.js"
import { rngFrom } from "../src/engine/cards.js"
import { emptyStats, countHand } from "../src/engine/stats.js"
import { emptyCoach, countSpots, TENDENCIES } from "../src/engine/coach.js"

const N = +process.argv[2] || 2000, s = emptyStats(), c = emptyCoach()
for (let o = 0; o < N; o++) {
  const n = [6, 5, 6, 7][o % 4], types = drawTypes(n, rngFrom("base|" + o)); types[o % n] = "balanced"
  const st = createOrbit({ key: "base" + o, seats: types.map((type, id) => ({ id, name: "b", type })), stack: 1000, sb: 5, bb: 10, ante: 10, hands: n })
  while (!st.done) {
    if (st.phase === "play") { act(st, decide(st)); continue }
    types.forEach((t, i) => { if (t === "balanced" && st.last.start[i] > 0 && st.last.hist.some((x) => x.s === i)) { countHand(st.last, i, s); countSpots(c, st.last, i) } })
    startHand(st)
  }
}
const at = (k) => (TENDENCIES[k].src === "coach" ? c : s)[k], out = Object.fromEntries(Object.keys(TENDENCIES).map((k) => [k, Math.round(at(k)[0] / at(k)[1] * 1000) / 1000]))
writeFileSync(new URL("../src/engine/baseline.js", import.meta.url), `// Made by scripts/make-baseline.mjs from ${s.hands} hands. How often the Balanced bot does each thing.\nexport const BASELINE = ${JSON.stringify(out)}\n`)
console.log(s.hands, "hands", out, "\nwsd", s.wsd, "charts", Object.fromEntries(["oLoose", "oTight", "dLoose", "dTight", "limp"].map((k) => [k, c[k]])))
