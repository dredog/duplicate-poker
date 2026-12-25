import test from "node:test"
import assert from "node:assert/strict"
import { toImps, crossImps, impPlaces, IMP_FROM, MISSED_IMPS } from "../src/engine/imps.js"
import { compute, scoreSeat, openSeats, wholeField, FORMATS } from "../src/engine/tournament.js"
import { packResult, savedResult } from "../src/engine/result.js"

test("differences in big blinds follow the scale, and every number of IMPs can come up", () => {
  assert.equal(IMP_FROM.length, 16); IMP_FROM.forEach((x, i) => { assert.equal(toImps(x), i + 1); assert.equal(toImps(x - .1), i) }); assert.ok(IMP_FROM.every((x, i) => !i || x > IMP_FROM[i - 1]))
  for (const [bb, n] of [[0, 0], [1, 0], [1.5, 0], [2, 1], [4.9, 1], [5, 2], [10, 3], [25, 5], [50, 8], [99.9, 12], [100, 13], [150, 16], [700, 16]]) {
    assert.equal(toImps(bb), n, bb + " bb"); assert.equal(toImps(-bb), 0 - n, -bb + " bb")
  }
})
test("each comparison is converted first and averaged after", () => {
  assert.equal(crossImps(1500, [1000, 1400], 10), (8 + 3) / 2)
  assert.deepEqual(scoreSeat([1500, 1000, 1400], 10).map((s) => s.imps), [5.5, -7.5, 2])   // 8+3, -8-7, -3+7, halved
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
