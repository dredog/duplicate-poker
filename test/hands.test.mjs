import test from "node:test"
import assert from "node:assert/strict"
import { rngFrom } from "../src/engine/cards.js"
import { createOrbit, startHand, act, legal } from "../src/engine/orbit.js"
import { streetsOf, lineOf } from "../src/engine/hands.js"
import { compute } from "../src/engine/tournament.js"

test("the pots and streets of a hand add up to what was won", () => {
  const r = rngFrom("hands")
  for (let i = 0; i < 400; i++) {
    const n = 5 + i % 3, spec = { key: "h" + i, seats: Array.from({ length: n }, (_, id) => ({ id, name: "P" + id, type: "balanced" })), stack: 200, sb: 1, bb: 2, ante: 2, hands: n }, st = createOrbit(spec)
    while (!st.done) {
      if (st.phase !== "play") { startHand(st); continue }
      const L = legal(st), x = r(); act(st, x < .25 ? "f" : x < .7 ? "c" : "r" + Math.round(L.min + (x > .93 ? 1 : r() * .3) * (L.max - L.min)))
    }
    for (const h of st.results) {
      const rows = streetsOf(h, spec)
      if (h.skipped) { assert.equal(rows.length, 0); continue }
      assert.equal(rows.flatMap((x) => x.acts).length, h.hist.length)
      assert.deepEqual(rows.flatMap((x) => x.cards), h.board.slice(0, [0, 3, 4, 5][rows.length - 1]))
      // Everything put in, less the part of the last bet nobody matched, is the pot that was won.
      // That only happens when everyone else folds or a caller is all in.
      const { end } = rows.at(-1), spent = h.net.map((x, s) => h.wins[s] - x)
      assert.equal(spent.reduce((a, b) => a + b), h.pot); assert.ok(end >= h.pot)
      if (h.showdown && !spent.some((x, s) => !h.folded[s] && x === h.start[s])) assert.equal(end, h.pot)
      for (let s = 0; s < n; s++) if (h.start[s] <= 0) assert.equal(lineOf(h, s), "Out of chips")
    }
  }
})
test("an orbit can't be looked back on while anyone still has to play its cards", () => {
  const t = { id: "x", seed: "look", format: "standard", stack: 200, bb: 2, bots: 2 }, slots = { 0: { name: "Ann", pid: "a", from: 0 }, 1: { name: "Bo", pid: "b", from: 0 } }, logs = {}, cache = {}
  let steps = 0
  for (let r = compute(t, slots, logs, cache); r.g < 2; r = compute(t, slots, logs, cache)) {
    const open = r.current.tables.filter((x) => !x.run.done)
    assert.ok(open.length); assert.equal(r.orbits.length, r.g); assert.ok(r.orbits.every((o) => o.g < r.g && o.tables.every((x) => x.run.done)))
    const x = open[0]; (logs[x.key] = logs[x.key] || {})[x.run.waiting.key] = "c"; assert.ok(++steps < 3000)
  }
})
