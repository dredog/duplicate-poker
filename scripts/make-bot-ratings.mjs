// Measures how each bot type of one bot version rates, for src/engine/bot-ratings.data.js:
//   npm run rate-bots                 the current version
//   npm run rate-bots -- 6 5 600      version 6, in 600 tournaments mixed with version 5, whose ratings stay as they are
// Without a second version, the Balanced bot is set to 1500. With one, both versions sit at the same tables, so that the
// new ratings are on the same scale and people's ratings still mean the same after the bots change.
import { writeFileSync } from "node:fs"
import { availableParallelism } from "node:os"
import { Worker, isMainThread, parentPort, workerData } from "node:worker_threads"
import { BOTS, FORMATS, BB, FULL, IMPS, WIN_BONUS, scoreSeat } from "../src/engine/tournament.js"
import { MOVES } from "../src/engine/movements.js"
import { rngFrom, shuffle } from "../src/engine/cards.js"
import { createOrbit, startHand, act } from "../src/engine/orbit.js"
import { decide } from "../src/engine/bots.js"
import { drawTypes } from "../src/engine/profiles.js"
import { byScore, mainScore } from "../src/engine/imps.js"
import { chance, weight, RATING } from "../src/engine/ratings.js"
import { BOT_RATINGS } from "../src/engine/bot-ratings.data.js"

const F = FORMATS.open, S = F.stages[0], moves = MOVES[`${S.tables}x${S.seats}x${S.orbits}`]
// One tournament of bots only, best first. Each bot decides with its own version.
function play(seed, versions) {
  const r = rngFrom("rate|" + seed), half = F.size / versions.length
  const field = shuffle(versions.flatMap((v) => drawTypes(half, r, v).map((type) => ({ type, v }))), r).map((b, id) => ({ ...b, id, imps: 0, pts: 0, pct: 0, diff: 0 }))
  moves.forEach((plan, g) => {
    const chips = Array.from({ length: S.tables }, (_, k) => {
      const seats = plan.map((row) => ({ id: row[k], name: "b", type: field[row[k]].type }))
      const st = createOrbit({ key: `${seed}|${g}`, seats, stack: FULL, sb: BB / 2, bb: BB, ante: BB, hands: S.seats, bots: versions[0] })
      while (!st.done) { if (st.phase !== "play") { startHand(st); continue } st.spec.bots = field[seats[st.toAct].id].v; act(st, decide(st)) }
      return st.chips
    })
    plan.forEach((row, s) => scoreSeat(chips.map((c) => c[s]), BB, IMPS, WIN_BONUS).forEach((x, k) => { const b = field[row[k]]; b.imps += x.imps; b.pts += x.pts || 0; b.pct += x.pct; b.diff += x.diff }))
  })
  return field.sort(byScore(mainScore({ imps: IMPS, win: WIN_BONUS }))).map((b) => [b.type, b.v])
}

if (!isMainThread) {
  const { from, to, versions } = workerData
  for (let i = from; i < to; i++) parentPort.postMessage(play("bots" + i, versions))
} else {
  const version = +process.argv[2] || BOTS, beside = +process.argv[3] || 0, N = +process.argv[4] || 300
  if (beside && !BOT_RATINGS[beside]) { console.error(`Version ${beside} has no ratings yet.`); process.exit(1) }
  const cores = Math.min(N, availableParallelism()), events = []
  await Promise.all(Array.from({ length: cores }, (_, i) => new Promise((ok, no) => {
    const w = new Worker(new URL(import.meta.url), { workerData: { from: Math.floor(i * N / cores), to: Math.floor((i + 1) * N / cores), versions: beside ? [version, beside] : [version] } })
    w.on("message", (e) => events.push(e)); w.on("error", no); w.on("exit", ok)
  })))
  // Fit the ratings to who finished ahead of whom. Rare types are pulled toward the average, as far as chance could explain them.
  const fixed = beside ? BOT_RATINGS[beside] : {}, r = {}, n = {}, PULL = 40
  for (const e of events) for (const [t, v] of e) if (v === version) { r[t] = RATING.start; n[t] = (n[t] || 0) + 1 }
  const of = ([t, v]) => (v === version ? r[t] : fixed[t] ?? fixed.balanced), Q = Math.log(10) / 400, m = F.size - 1, w = weight(m) / m
  for (let i = 0; i < 200; i++) {
    const g = {}, h = {}; for (const t in r) g[t] = h[t] = 0
    for (const e of events) e.forEach((a, x) => { if (a[1] !== version) return; e.forEach((b, y) => { if (x === y) return; const p = chance(of(a) - of(b)); g[a[0]] += Q * w * ((x < y) - p); h[a[0]] += Q * Q * w * p * (1 - p) }) })
    const total = Object.values(n).reduce((a, b) => a + b), mean = Object.keys(r).reduce((a, t) => a + r[t] * n[t], 0) / total
    for (const t in r) r[t] += .6 * (g[t] - (r[t] - mean) / PULL ** 2) / (h[t] + 1 / PULL ** 2)
    if (!beside) { const d = r.balanced - RATING.start; for (const t in r) r[t] -= d }
  }
  const mine = Object.fromEntries(Object.entries(r).sort((a, b) => b[1] - a[1]).map(([t, x]) => [t, Math.round(x)])), all = { ...BOT_RATINGS, [version]: mine }
  writeFileSync(new URL("../src/engine/bot-ratings.data.js", import.meta.url), `// How each bot type rates, for every bot version that has been measured. Made by scripts/make-bot-ratings.mjs.
// People's ratings are worked out from these, so changing a version that has been played changes past ratings.
export const BOT_RATINGS = {
${Object.entries(all).map(([v, x]) => `  ${v}: ${JSON.stringify(x)},`).join("\n")}
}
`)
  console.log(`Version ${version}, ${events.length} tournaments`); console.table(Object.fromEntries(Object.keys(mine).map((t) => [t, { rating: mine[t], seats: n[t], "give or take": Math.round(1.96 * 223 / Math.sqrt(n[t])) }])))
}
