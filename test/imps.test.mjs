import test from "node:test"
import assert from "node:assert/strict"
import { toImps, crossImps, sharedPlaces, byScore, IMP_OVER, IMPS, MISSED_IMPS, WIN_BONUS, missedImps } from "../src/engine/imps.js"
import { compute, scoreSeat, openSeats, wholeField, FORMATS } from "../src/engine/tournament.js"
import { makeGame } from "../src/engine/games.js"
import { packResult, savedResult } from "../src/engine/result.js"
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
test("the win bonus counts each win and loss once, whatever the gap", () => {
  assert.equal(crossImps(201, [200, 201], 2, IMPS, 3), 1.5)   // half a big blind ahead of one, level with the other
  assert.equal(crossImps(200, [180, 260], 2, IMPS, 3), ((4 + 3) - (8 + 3)) / 2)   // 10 bb ahead of one, 30 bb behind the other
  assert.equal(crossImps(200, [180, 260], 2, IMPS, 5), ((4 + 5) - (8 + 5)) / 2)
  assert.equal(missedImps(0), MISSED_IMPS); assert.equal(missedImps(5), MISSED_IMPS - 1)
  assert.equal(makeGame({ id: "ABCDEF", seed: "g", deals: 6, stack: 200 }).win, WIN_BONUS)
  assert.equal(dailyOn("2026-12-25").win, 3)   // played with this, so it must not change afterwards
})
test("only events saved with a win bonus get one, and it decides places with the IMPs", () => {
  const t = { id: "w", seed: "bonus", format: "open", stack: 200, bb: 2, bots: 4, imps: IMPS }, plain = compute(t, {}, {}), won = compute({ ...t, win: 3 }, {}, {})
  assert.deepEqual(compute({ ...t, win: 0 }, {}, {}).standings, plain.standings)
  plain.orbits.forEach((o, i) => { for (const id in o.score) { const a = o.score[id], b = won.orbits[i].score[id], lost = a.of - a.beat - a.tied; assert.equal(a.pct, b.pct); assert.ok(Math.abs(b.imps - a.imps - 3 * (a.beat - lost) / a.of) < 1e-9) } })
  won.standings.forEach((p, i) => { if (i) assert.ok(won.standings[i - 1].imps >= p.imps - 1e-9) })
  assert.notDeepEqual(won.standings.map((p) => p.id), plain.standings.map((p) => p.id))
  const id = openSeats(t, {})[0], late = { [id]: { name: "Late", pid: "x", from: 2 } }
  assert.ok(Math.abs(compute({ ...t, win: 3 }, late, {}, {}, 2).players[id].imps - 2 * missedImps(3)) < 1e-9)
})
