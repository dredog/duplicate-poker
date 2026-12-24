// Works out who sits where for each stage shape and writes src/engine/movements.js.
// Goals: everyone plays every seat as equally often as possible, and across a stage each player
// is compared with, and sits beside, as many different people as possible.
import fs from "node:fs"
import { rngFrom } from "../src/engine/cards.js"
// [tables, seats per table, orbits]
const SHAPES = [[3, 6, 6], [2, 5, 6], [3, 6, 8], [2, 5, 8], [4, 7, 5], [3, 6, 5]]
const IT = 250000, W = 14
const out = {}
for (const [T, S, O] of SHAPES) {
  const N = T * S, id = (a, b) => (a < b ? a * N + b : b * N + a)
  let champ = null, champCost = Infinity
  for (let run = 0; run < 12; run++) {
  const r = rngFrom(`mv${T}${S}${O}${run}`)
  // at[orbit][seat][table] = player
  const at = Array.from({ length: O }, (_, o) => Array.from({ length: S }, (_, s) => Array.from({ length: T }, (_, t) => ((s + o) % S) * T + t)))
  const cmp = new Int16Array(N * N), mate = new Int16Array(N * N), seat = new Int16Array(N * S)
  const count = (o, d) => {
    for (let s = 0; s < S; s++) for (let t = 0; t < T; t++) {
      const p = at[o][s][t]; seat[p * S + s] += d
      for (let u = t + 1; u < T; u++) cmp[id(p, at[o][s][u])] += d
      for (let q = s + 1; q < S; q++) mate[id(p, at[o][q][t])] += d
    }
  }
  for (let o = 0; o < O; o++) count(o, 1)
  const cost = () => { let c = 0; for (let i = 0; i < N * N; i++) c += cmp[i] ** 2 * 3 + mate[i] ** 2; for (const v of seat) c += v ** 2 * W; return c }
  let cur = cost(), best = cur, bestAt = JSON.stringify(at)
  for (let i = 0; i < IT; i++) {
    const temp = 40 * (1 - i / IT) ** 2 + .05, o = Math.floor(r() * O)
    const s1 = Math.floor(r() * S), t1 = Math.floor(r() * T), s2 = r() < .6 ? s1 : Math.floor(r() * S), t2 = Math.floor(r() * T)
    if (s1 === s2 && t1 === t2) continue
    const swap = () => { const x = at[o][s1][t1]; at[o][s1][t1] = at[o][s2][t2]; at[o][s2][t2] = x }
    count(o, -1); swap(); count(o, 1)
    const c = cost()
    if (c <= cur || r() < Math.exp((cur - c) / temp)) { cur = c; if (c < best) { best = c; bestAt = JSON.stringify(at) } }
    else { count(o, -1); swap(); count(o, 1) }
  }
  if (best < champCost) { champCost = best; champ = bestAt }
  }
  const res = JSON.parse(champ); out[`${T}x${S}x${O}`] = res
  const cmp = new Int16Array(N * N), mate = new Int16Array(N * N), seat = new Int16Array(N * S)
  res.forEach((R) => R.forEach((row, s) => row.forEach((p, t) => {
    seat[p * S + s]++
    for (const q of row.slice(t + 1)) cmp[id(p, q)]++
    for (const other of R.slice(s + 1)) mate[id(p, other[t])]++
  })))
  const met = (a) => a.filter((v) => v > 0).length
  console.log(`${T}x${S}x${O}: times in each seat ${Math.min(...seat)}-${Math.max(...seat)}; compared with one person at most ${Math.max(...cmp)}x, ${met(cmp)} of ${N * (N - 1) / 2} pairs; same table at most ${Math.max(...mate)}x, ${met(mate)} pairs`)
}
fs.writeFileSync(new URL("../src/engine/movements.js", import.meta.url), "// Made by scripts/make-movements.mjs. MOVES[shape][orbit][seat][table] = player\nexport const MOVES = " + JSON.stringify(out) + "\n")
