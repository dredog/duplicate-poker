import test from "node:test"
import assert from "node:assert/strict"
import { toImps, crossImps, impPlaces, IMP_OVER, IMPS, MISSED_IMPS } from "../src/engine/imps.js"
import { compute, scoreSeat, openSeats, wholeField, FORMATS } from "../src/engine/tournament.js"
import { makeGame } from "../src/engine/games.js"
import { packResult, savedResult } from "../src/engine/result.js"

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
  const by = (r, k) => r.standings.map((p) => [p.id, p.place, p.pct, p.diff, ...(k ? [p[k]] : [])])
  assert.deepEqual(by(old), by(now)); assert.notDeepEqual(by(old, "imps"), by(now, "imps"))
  for (const [r, v] of [[old, 1], [now, 2]]) { const o = r.orbits[0], chips = o.tables.map((x) => x.run.st.chips[0]); o.plan[0].forEach((id, k) => assert.equal(o.score[id].imps, scoreSeat(chips, 2, v)[k].imps)) }
  assert.equal(makeGame({ id: "ABCDEF", seed: "g", deals: 6, stack: 200 }).imps, IMPS)
})
test("each comparison is converted first and averaged after", () => {
  assert.equal(crossImps(300, [200, 280], 2), (11 + 4) / 2)   // 50 bb and 10 bb ahead
  assert.deepEqual(scoreSeat([300, 200, 280], 2).map((s) => s.imps), [7.5, -10.5, 3])   // 11+4, -11-10, -4+10, halved
})
test("equal IMP totals share a place", () => assert.deepEqual(impPlaces([3, 7.5, 3, -1]), [2, 1, 2, 4]))

test("a tournament carries both scores, and IMPs never decide a place or a cut", () => {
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
test("a missed orbit costs the same IMPs whatever the cards did, and places during play cover everyone", () => {
  const t = { id: "m", seed: "missed", format: "standard", stack: 1000 }, id = openSeats(t, {})[0]
  const r = compute(t, { [id]: { name: "Late", pid: "x", from: 2 } }, {}, {}, 2)
  assert.equal(r.players[id].imps, 2 * MISSED_IMPS)
  const later = wholeField(compute(t, {}, {}, {}, 8)); assert.equal(later.length, 18); assert.ok(later.every((p) => p.impPlace >= 1))
  assert.ok(later.slice(10).every((p) => p.impPlace > 10))
})
