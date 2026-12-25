import test from "node:test"
import assert from "node:assert/strict"
import { createHash } from "node:crypto"
import { MOVES } from "../src/engine/movements.js"
import { lineup, meetings, seatPeople } from "../src/engine/draw.js"
import { compute, openSeats, FORMATS } from "../src/engine/tournament.js"
import { PLANNED } from "../src/engine/profiles.js"

const hash = (x) => createHash("sha256").update(JSON.stringify(x)).digest("hex").slice(0, 16)
const pairsOf = (a) => a.flatMap((x, i) => a.slice(0, i).map((y) => [x, y]))
const person = (k, from = 0) => ({ name: "P" + k, pid: "p" + k, from })
// People who always check or call. `each` runs before every step and may change the seats.
function play(t, slots, each = () => {}) {
  const logs = {}, cache = {}; let r
  while (!(r = compute(t, slots, logs, cache)).done) { each(r); const w = r.current.tables.find((x) => !x.run.done); (logs[w.key] = logs[w.key] || {})[w.run.waiting.key] = "c" }
  return r
}
// How often these players held the same seat in the same orbit.
const compared = (orbits, ids) => orbits.reduce((a, o) => a + o.plan.reduce((b, row) => b + pairsOf(row.filter((id) => ids.includes(id))).length, 0), 0)

test("every rotation has a full line-up whose first numbers meet more than chance", () => {
  for (const k in MOVES) {
    const line = lineup(MOVES[k]), { n, compared: c } = meetings(MOVES[k]), mean = (a, ps) => ps.reduce((s, [x, y]) => s + a[x][y], 0) / ps.length
    assert.deepEqual(line.slice().sort((a, b) => a - b), Array.from({ length: n }, (_, i) => i), k)
    for (let p = 2; p <= n / 2; p++) assert.ok(mean(c, pairsOf(line.slice(0, p))) > mean(c, pairsOf(line)), `${k} with ${p} people`)
  }
})
test("five people in a standard tournament are all compared, 13 times in all, and 9 of 10 pairs in the final", () => {
  const group = (k) => { const { compared: c } = meetings(MOVES[k]), v = pairsOf(lineup(MOVES[k]).slice(0, 5)).map(([x, y]) => c[x][y]); return [v.filter(Boolean).length, v.reduce((a, b) => a + b, 0)] }
  assert.deepEqual(group("3x6x6"), [10, 13]); assert.deepEqual(group("2x5x6"), [9, 9])
  assert.deepEqual(group("3x6x12"), [10, 19])   // the format without a cut
})
// Seats in saved tournaments are worked out from these. If this fails, keep the old order for the old version instead of updating the value.
test("the line-ups in use never change", () => {
  assert.equal(hash(["3x6x6", "2x5x6", "3x6x8", "2x5x8", "4x7x5", "3x6x5"].map((k) => lineup(MOVES[k]))), "40fba498f4ca4bf9")
  const later = { "3x6x12": "b674a204ff353907", "3x6x4": "ae2b4c562f48bfcf", "2x5x4": "88b606750d6e070b" }
  for (const k in later) assert.equal(hash(lineup(MOVES[k])), later[k], k)
})
test("people get the best seats at the start, late, and again after the cut", () => {
  const t = { id: "d", seed: "draw2", format: "standard", stack: 1000, bots: PLANNED }, order = openSeats(t, {}), slots = {}
  assert.equal(new Set(order).size, 18)
  for (let k = 0; k < 4; k++) slots[openSeats(t, slots)[0]] = person(k)
  assert.deepEqual(Object.keys(slots).map(Number).sort(), order.slice(0, 4).sort())
  // Someone gives up a seat and the next person to sign up fills the gap.
  delete slots[order[1]]; assert.equal(openSeats(t, slots)[0], order[1]); slots[order[1]] = person(9)
  let before = null
  const r = play(t, slots, (now) => {
    if (now.g === 0) before = now.current.plan
    if (now.g === 1 && !slots[order[4]]) { assert.equal(openSeats(t, slots)[0], order[4]); slots[order[4]] = person(4, 2) }
  })
  assert.deepEqual(r.orbits[0].plan, before)   // a late entrant moves nobody
  assert.equal(compared(r.orbits.slice(0, 6), order.slice(0, 5)), 13)
  const last = r.orbits.slice(6), ids = last[0].plan.flat(), people = ids.filter((id) => slots[id]), { compared: c } = meetings(MOVES["2x5x6"])
  assert.equal(new Set(ids).size, 10); assert.ok(people.length > 1)
  assert.equal(compared(last, people), pairsOf(lineup(MOVES["2x5x6"]).slice(0, people.length)).reduce((a, [x, y]) => a + c[x][y], 0))
})
test("the draw after a cut seats everyone once, however many people are left", () => {
  for (const [k, n] of [["2x5x6", 10], ["3x6x5", 18]]) for (let p = 0; p <= n; p++) {
    const order = Array.from({ length: n }, (_, i) => i + 40), out = seatPeople(MOVES[k], order, (id) => id < 40 + p)
    assert.deepEqual(out.slice().sort((a, b) => a - b), order); assert.deepEqual(lineup(MOVES[k]).slice(0, p).map((x) => out[x]), order.slice(0, p))
  }
})
// The draw and the results the site gave before the planned draw existed.
const before = (name, format, rev, want) => test(`before the planned draw, ${name} keeps its random draw`, () => {
  const t = { id: "dec24-10pm", seed: "dec24-10pm-7f3a91", format, rev, stack: 1000, bots: 2 }, slots = {}
  openSeats(t, {}).slice(0, 5).forEach((i, k) => { slots[i] = person(k) })
  assert.deepEqual(Object.keys(slots), ["2", "3", "11", "13", "16"])
  const r = play(t, slots)
  assert.equal(hash([r.orbits.map((o) => o.plan), r.standings.map((s) => [s.id, s.type, s.pct, s.diff, s.place])]), want)
})
before("a standard tournament", "standard", "", "bb693fcb5601034b")
before("the Dec 24 event", "open", "n", "159881e4830baab1")
test("the first seat of every format is free to take", () => {
  for (const format in FORMATS) assert.equal(openSeats({ seed: "f", format, bots: PLANNED }, {}).length, FORMATS[format].size)
})
