// Works out who sits where for each stage shape and writes src/engine/movements.js.
// Goals: everyone plays every seat as equally often as possible, and across a stage each player
// is compared with, and sits beside, as many different people as possible.
import fs from "node:fs"
import { rngFrom, shuffle } from "../src/engine/cards.js"
import { MOVES } from "../src/engine/movements.js"
// [tables, seats per table, orbits]
const SHAPES = [[3, 6, 6], [2, 5, 6], [3, 6, 8], [2, 5, 8], [4, 7, 5], [3, 6, 5], [3, 6, 4], [2, 5, 4], [3, 6, 9], [3, 8, 7], [2, 8, 7], [2, 6, 6]]
// One-stage shapes with enough orbits for everyone to be compared with everyone else.
const COVER = [[3, 6, 12]]
const IT = 250000, W = 14
// Shapes already in the file are kept, because tournaments played with them are worked out from them again.
const out = { ...MOVES }

// Try random changes, keeping good ones and, less and less often, bad ones. step() makes a change and returns
// [what it did to the cost, how to undo it].
function anneal(r, cost, step, tries, hot, cold) {
  for (let i = 0; i < tries && cost > 0; i++) {
    const [d, undo] = step(), temp = hot * (1 - i / tries) ** 2 + cold
    if (d <= 0 || r() < Math.exp(-d / temp)) cost += d; else undo()
  }
  return cost
}
const pick = (r, n) => Math.floor(r() * n)
// Everyone is compared with everyone, and plays every seat once in each block of S orbits. Within a block the first
// orbit is turned S times: player i of a group of S becomes player i + 1, and each seat moves on by `turn` seats.
// That fixes the seats, so only the first orbit of each block has to be searched for.
function cover(T, S, O) {
  const N = T * S, blocks = O / S, swapIn = (a, i, j) => { [a[i], a[j]] = [a[j], a[i]] }, mod = (x) => ((x % S) + S) % S
  const id = (a, b) => (a < b ? a * N + b : b * N + a)
  for (let run = 0; ; run++) {
    const r = rngFrom(`cover${T}${S}${O}${run}`), turn = Array.from({ length: blocks }, () => pick(r, S))
    const first = turn.map(() => shuffle([...Array(N).keys()], r))   // first[block][seat * T + table] = player
    const grow = () => first.flatMap((a, b) => Array.from({ length: S }, (_, k) => {
      const R = Array.from({ length: S }, () => [])
      a.forEach((p, x) => R[mod(Math.floor(x / T) + turn[b] * k)].push(Math.floor(p / S) * S + mod(p + k)))
      return R
    }))
    const cost = () => {
      const met = new Int16Array(N * N), n = new Int16Array(N * S); let c = 0
      const at = grow()
      at.forEach((R) => R.forEach((row, s) => row.forEach((p, i) => { n[p * S + s]++; for (const q of row.slice(i + 1)) met[id(p, q)]++ })))
      for (let i = 0; i < N; i++) for (let j = i + 1; j < N; j++) { const v = met[id(i, j)]; c += v === 0 ? 2 : v > 2 ? v - 2 : 0 }
      for (const v of n) c += Math.abs(v - blocks)
      return c
    }
    let now = cost()
    if (anneal(r, now, () => {
      const a = first[pick(r, blocks)], i = pick(r, N), j = pick(r, N), was = now
      swapIn(a, i, j); now = cost()
      return [now - was, () => { swapIn(a, i, j); now = was }]
    }, 60000, 20, 2)) continue
    // Last, who sits at which table: as many different people beside you as possible.
    const at = grow(), mates = () => {
      const m = new Int16Array(N * N)
      at.forEach((R) => { for (let t = 0; t < T; t++) for (let a = 0; a < S; a++) for (let b = a + 1; b < S; b++) m[id(R[a][t], R[b][t])]++ })
      return m.reduce((a, v) => a + v * v, 0)
    }
    now = mates()
    anneal(r, now, () => {
      const row = at[pick(r, O)][pick(r, S)], a = pick(r, T), b = pick(r, T), was = now
      swapIn(row, a, b); now = mates()
      return [now - was, () => { swapIn(row, a, b); now = was }]
    }, 2e5, 8, .3)
    return at
  }
}
for (const [T, S, O] of [...SHAPES, ...COVER]) {
  if (MOVES[`${T}x${S}x${O}`]) continue
  const N = T * S, id = (a, b) => (a < b ? a * N + b : b * N + a)
  let champ = COVER.some((x) => x.join() === [T, S, O].join()) ? JSON.stringify(cover(T, S, O)) : null, champCost = Infinity
  for (let run = 0; run < 12 && !(run === 0 && champ); run++) {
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
