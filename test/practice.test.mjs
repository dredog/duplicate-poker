import test from "node:test"
import assert from "node:assert/strict"
import { compute, openSeats, BOTS } from "../src/engine/tournament.js"
import { against, plans, startRead } from "../src/engine/exploit.js"
import { typeOf } from "../src/engine/profiles.js"
import { createOrbit, act } from "../src/engine/orbit.js"
import { emptyStats } from "../src/engine/stats.js"
import { emptyCoach } from "../src/engine/coach.js"

const P = typeOf("balanced").p
const table = (line, h) => { const st = createOrbit({ key: "k", seats: Array.from({ length: 6 }, (_, id) => ({ id, name: "", type: "balanced" })), stack: 1000, sb: 5, bb: 10, ante: 10, hands: 6 }); line.split(" ").filter(Boolean).forEach((a) => act(st, a)); return (read) => against(P, st, h, read) }
test("the bots change nothing without a read, or against anyone else", () => {
  assert.deepEqual(table("f f r25 f f c c", 5)({}).bluff, 1)
  const folded = table("f f r25", 3); assert.deepEqual(folded({ f3b: 1, fsteal: 1, fcb: 1 }), P)   // the player already folded
})
test("each habit gets the right answer", () => {
  assert.ok(table("f f", 2)({ fsteal: 1 }).open > 1.3)                         // steal from a blind who gives up
  const open = table("f f r25", 5); assert.ok(open({ f3b: 1 }).three > 2 && open({ f3b: -1 }).three < 1)
  assert.ok(table("f f r25 r80 f f", 0)({ three: -1 }).call < .5)              // believe a rare 3-bet
  const flop = table("f f f r25 f c c", 0); assert.equal(flop({ fcb: 1 }), P)  // the player acts next, so nothing to decide
  const bb = table("f f f r25 f c", 0)({ fcb: 1 }), station = table("f f f r25 f c", 0)({ fcb: -1 })
  assert.ok(bb.bluff > 1.8 && station.bluff < .2 && station.big > 0 && station.thin > 0)
  assert.ok(table("f f f r25 f c c r30", 0)({ afq: -1 }).loose < 0)
})
const T = (known) => ({ id: "p", seed: "prac", format: "practice", stack: 200, bb: 2, imps: 2, bots: BOTS, known })
const finish = (t, choose) => {
  const slots = { 0: { name: "Ann", pid: "me", from: 0 } }, logs = {}, cache = {}; let r, n = 0
  while (!(r = compute(t, slots, logs, cache)).done) { assert.ok(++n < 900); const x = r.current.tables[0]; (logs[x.key] = logs[x.key] || {})[x.run.waiting.key] = choose(x.run.st) }
  assert.deepEqual(compute(t, slots, logs, {}).standings, r.standings); return r
}
test("practice scores one person against two bots facing the same opponents", () => {
  assert.deepEqual(openSeats(T(), {}), [0])
  const r = finish(T(), () => "c")
  assert.deepEqual(r.standings.map((x) => x.id).sort((a, b) => a - b), [0, 6, 12]); assert.equal(r.orbits.length, 6)
  for (const o of r.orbits) {
    assert.deepEqual(o.tables.map((t) => t.spec.seats.map((s) => s.id % 6).join()), Array(3).fill(o.tables[0].spec.seats.map((s) => s.id).join()))
    assert.equal(o.score[0].of, 2)
  }
  // Someone who only ever calls is read as a caller, and more surely as the orbits go by.
  assert.ok(Object.values(r.orbits[0].read).every((x) => x === 0)); assert.ok(r.read.vpip > .5 && r.read.afq < -.5)
  assert.ok(plans(r.read).length > 0); assert.deepEqual(plans(r.orbits[0].read), [])
})
test("what is known at the start is capped, so a session can still move it", () => {
  const s = emptyStats(); s.fcb = [300, 400]; const k = startRead(s, emptyCoach())
  assert.deepEqual(k.fcb, [37.5, 50]); assert.ok(finish(T(k), () => "f").orbits[0].read.fcb > .5)
})
