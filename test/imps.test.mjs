import test from "node:test"
import assert from "node:assert/strict"
import { toImps, crossImps, sharedPlaces, byScore, IMP_OVER, IMPS, MISSED_IMPS, WIN_BONUS, winWorth } from "../src/engine/imps.js"
import { compute, scoreSeat, openSeats, wholeField, FORMATS } from "../src/engine/tournament.js"
import { makeGame } from "../src/engine/games.js"
import { packResult, savedResult } from "../src/engine/result.js"
import { averagePct } from "../src/engine/rating.js"
import { dailyOn } from "../src/schedule.js"

test("the scale starts and ends where it should, and every number of IMPs can come up", () => {
  for (const [bb, n] of [[0, 0], [.5, 0], [1, 0], [1.01, 1], [3, 1], [3.01, 2], [5.5, 2], [5.51, 3], [10, 4], [25, 7], [50, 11], [100, 16], [184, 22], [184.5, 23], [199.5, 23], [200, 24], [700, 24]]) {
    assert.equal(toImps(bb), n, bb + " bb"); assert.equal(toImps(-bb), 0 - n, -bb + " bb")
  }
  assert.equal(IMP_OVER.length, 23); IMP_OVER.forEach((x, i) => { assert.equal(toImps(x), i); assert.equal(toImps(x + .5), i + 1) })
  // A step never gets narrower, and an edge reached by dividing chips counts as the edge.
  IMP_OVER.forEach((x, i) => { if (i > 1) assert.ok(x - IMP_OVER[i - 1] >= IMP_OVER[i - 1] - IMP_OVER[i - 2]) }); assert.equal(toImps(.1 + .2 + .7), 0)
})
test("events set up before the 24-step scale keep the first one", () => {
  for (const [bb, n] of [[1.9, 0], [2, 1], [5, 2], [99.9, 12], [100, 13], [150, 16], [700, 16]]) { assert.equal(toImps(bb, 1), n); assert.equal(toImps(-bb, 1), 0 - n) }
  const t = { id: "v", seed: "v", format: "standard", stack: 200, bb: 2, bots: 2 }, old = compute(t, {}, {}), now = compute({ ...t, imps: IMPS }, {}, {})
  assert.ok(old.standings.every((p) => p.main === "mp") && now.standings.every((p) => p.main === "imps"))
  // The first stage is dealt the same way, so only the scale differs there.
  const pcts = (r) => r.orbits[5].standings.map((p) => [p.id, p.pct, p.diff]).sort((a, b) => a[0] - b[0]); assert.deepEqual(pcts(old), pcts(now))
  for (const [r, v] of [[old, 1], [now, 2]]) { const o = r.orbits[0], chips = o.tables.map((x) => x.run.st.chips[0]); o.plan[0].forEach((id, k) => assert.equal(o.score[id].imps, scoreSeat(chips, 2, v)[k].imps)) }
  assert.equal(makeGame({ id: "ABCDEF", seed: "g", deals: 6, stack: 200 }).imps, IMPS)
})
test("each comparison is converted first and averaged after", () => {
  assert.equal(crossImps(300, [200, 280], 2), (11 + 4) / 2)   // 50 bb and 10 bb ahead
  assert.deepEqual(scoreSeat([300, 200, 280], 2).map((s) => s.imps), [7.5, -10.5, 3])   // 11+4, -11-10, -4+10, halved
})
test("equal IMP totals share a place", () => assert.deepEqual(sharedPlaces([3, 7.5, 3, -1]), [2, 1, 2, 4]))

test("an event decided by matchpoints carries both scores, and IMPs don't decide a place or a cut", () => {
  for (const format of ["standard", "three"]) {
    const r = compute({ id: "i", seed: "imps", format, stack: 1000 }, {}, {}), by = r.standings
    for (const o of r.orbits) for (const row of o.plan) assert.ok(Math.abs(row.reduce((a, id) => a + o.score[id].imps, 0)) < 1e-9)
    for (const p of by) assert.ok(Math.abs(p.imps - r.orbits.reduce((a, o) => a + (o.score[p.id]?.imps || 0), 0)) < 1e-9)
    // Inside each group that stopped at the same stage, places follow matchpoints and IMP places follow IMPs.
    let from = 0
    for (const at of [...FORMATS[format].stages.slice(1).map((s) => s.tables * s.seats).reverse(), FORMATS[format].size]) {
      const g = by.slice(from, at)
      g.forEach((p, i) => { assert.equal(p.place, from + i + 1); if (i) assert.ok(g[i - 1].pct >= p.pct - 1e-9); assert.equal(p.impPlace, from + 1 + g.filter((q) => q.imps > p.imps + 1e-9).length) })
      from = at
    }
    assert.ok(by.some((p) => p.place !== p.impPlace))
    assert.deepEqual(savedResult({ result: { final: packResult(r) } }).rows.map((x) => [x.imps, x.impPlace]), by.map((p) => [p.imps, p.impPlace]))
  }
})
test("in new events IMPs decide places and cuts, and matchpoints split ties", () => {
  let moved = 0
  for (const format of ["standard", "three", "open"]) for (const seed of ["i1", "i2", "i3"]) {
    const t = { id: "n", seed, format, stack: 200, bb: 2, bots: 2, imps: IMPS }, r = compute(t, {}, {}), rows = r.standings, F = FORMATS[format]
    let from = 0
    for (const at of [...F.stages.slice(1).map((s) => s.tables * s.seats).reverse(), F.size]) {
      const g = rows.slice(from, at)
      g.forEach((p, i) => {
        assert.equal(p.place, from + i + 1); assert.equal(p.pctPlace, from + 1 + g.filter((q) => q.pct > p.pct + 1e-9).length)
        if (i) { const q = g[i - 1]; assert.ok(q.imps > p.imps + 1e-9 || (Math.abs(q.imps - p.imps) < 1e-9 && q.pct >= p.pct - 1e-9)) }
      })
      from = at
    }
    // Whoever is in the next stage had the best IMPs when the cut was made.
    if (F.stages.length > 1) { const o = r.orbits[F.stages[0].orbits - 1], keep = F.stages[1].tables * F.stages[1].seats; assert.deepEqual(new Set(r.orbits[F.stages[0].orbits].plan.flat()), new Set(o.standings.slice(0, keep).map((p) => p.id))) }
    moved += rows.some((p) => p.pctPlace !== p.place)
    for (const p of r.players) assert.ok(Math.abs(p.imps - p.impOrbits.reduce((a, x) => a + x, 0)) < 1e-9)
    const kept = savedResult({ result: { final: packResult(r) } }).rows; assert.ok(kept.every((x, i) => x.main === "imps" && x.imps === rows[i].imps && x.pctPlace === rows[i].pctPlace && x.impOrbits.length === rows[i].n))
  }
  assert.ok(moved > 6)
  const p = (imps, pct, diff) => ({ imps, pct, diff })
  assert.ok(byScore("imps")(p(2, .4, 0), p(1, .9, 50)) < 0); assert.ok(byScore("imps")(p(1, .4, 9), p(1, .5, 0)) > 0); assert.ok(byScore("imps")(p(1, .5, 9), p(1, .5, 0)) < 0); assert.ok(byScore("mp")(p(9, .4, 9), p(1, .5, 0)) > 0)
})
test("a missed orbit costs the same IMPs whatever the cards did, and places during play cover everyone", () => {
  const t = { id: "m", seed: "missed", format: "standard", stack: 1000 }, id = openSeats(t, {})[0]
  const r = compute(t, { [id]: { name: "Late", pid: "x", from: 2 } }, {}, {}, 2)
  assert.equal(r.players[id].imps, 2 * MISSED_IMPS)
  const later = wholeField(compute(t, {}, {}, {}, 8)); assert.equal(later.length, 18); assert.ok(later.every((p) => p.impPlace >= 1))
  assert.ok(later.slice(10).every((p) => p.impPlace > 10))
})
test("points are the average IMPs plus 1 for each player beaten, and never more than 2 for matchpoints", () => {
  const pts = (chips) => scoreSeat(chips, 2, IMPS, WIN_BONUS).map((s) => s.pts)
  assert.deepEqual(pts([201, 200, 201]), [1.5, 0, 1.5])   // half a big blind apart is 0 IMPs: one win and one tie
  assert.deepEqual(pts([200, 180, 260]), [-2 + 1, -7, 9 + 2])   // +4 and -8, -4 and -10, +8 and +10
  assert.deepEqual(pts([220, 200]), [4 + 1, -4])   // two tables: one player to beat
  assert.deepEqual(pts([203, 202, 201, 200]).map((x) => +x.toFixed(6)), [2 + 1 / 3, 1.333333, .666667, -(1 / 3)].map((x) => +x.toFixed(6)))
  for (const n of [2, 3, 4, 6, 12]) { assert.equal(+(winWorth(n - 1) * (n - 1)).toFixed(9), Math.min(2, n - 1)); const s = scoreSeat(Array.from({ length: n }, (_, i) => 200 + i * 9), 2, IMPS, 1); assert.ok(Math.abs(s.reduce((a, x) => a + x.pts - x.par, 0)) < 1e-9) }
  assert.equal(scoreSeat([1, 2], 2)[0].pts, undefined)
  assert.equal(makeGame({ id: "ABCDEF", seed: "g", deals: 6, stack: 200 }).win, WIN_BONUS)
  assert.equal(dailyOn("2026-12-25").win, 1)   // played with this, so it must not change afterwards
})
test("only events saved with a win bonus use points, and points decide places and cuts there", () => {
  for (const format of ["open", "standard"]) {
    const t = { id: "w", seed: "bonus", format, stack: 200, bb: 2, bots: 4, imps: IMPS }, plain = compute(t, {}, {}), won = compute({ ...t, win: 1 }, {}, {}), F = FORMATS[format]
    assert.ok(plain.standings.every((p) => p.main === "imps" && p.pts === undefined) && won.standings.every((p) => p.main === "pts"))
    const a = plain.orbits[0], b = won.orbits[0]; for (const id in a.score) { assert.equal(a.score[id].imps, b.score[id].imps); assert.equal(b.score[id].pts, a.score[id].imps + a.score[id].beat + a.score[id].tied / 2) }
    const keep = F.stages[1] ? F.stages[1].tables * F.stages[1].seats : F.size
    for (const g of [won.standings.slice(0, keep), won.standings.slice(keep)]) g.forEach((p, i) => { if (i) assert.ok(g[i - 1].pts >= p.pts - 1e-9) })
    if (F.stages[1]) { const last = won.orbits[F.stages[0].orbits - 1].standings; assert.deepEqual(new Set(won.orbits[F.stages[0].orbits].plan.flat()), new Set(last.slice(0, keep).map((p) => p.id))) }
    for (const p of won.players) assert.ok(Math.abs(p.pts - p.ptOrbits.reduce((x, y) => x + y, 0)) < 1e-9)
    const kept = savedResult({ result: { final: packResult(won) } }).rows; assert.ok(kept.every((x, i) => x.pts === won.standings[i].pts && x.par === won.standings[i].par && x.ptOrbits.length === x.n))
  }
  const t = { id: "l", seed: "late", format: "open", stack: 200, bb: 2, bots: 4, imps: IMPS, win: 1 }, id = openSeats(t, {})[0]
  assert.ok(Math.abs(compute(t, { [id]: { name: "Late", pid: "x", from: 2 } }, {}, {}, 2).players[id].pts - 2 * (MISSED_IMPS + .8)) < 1e-9)
})
test("the average matchpoint percent counts every tournament the same", () => {
  assert.equal(averagePct([]), null); assert.equal(averagePct([{ pct: .75 }, { pct: .5 }, { pct: .25 }, { pct: .5 }]), 50)
  assert.ok(Math.abs(averagePct([...Array(5).fill({ pct: .8 }), ...Array(5).fill({ pct: .4 })]) - 60) < 1e-9)
})
