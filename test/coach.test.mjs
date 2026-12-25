import test from "node:test"
import assert from "node:assert/strict"
import { compute } from "../src/engine/tournament.js"
import { playerStats, emptyStats, addStats } from "../src/engine/stats.js"
import { playerCoach, countBoard, emptyCoach, addCoach, advise, readOf, baseOf, measure, SITS, TENDENCIES } from "../src/engine/coach.js"
import { BOTS } from "../src/engine/profiles.js"
import { BASELINE } from "../src/engine/baseline.js"

// A board as a table records it: 5 seats, button in seat 0, one line of play for seat 3.
const board = (net, acts, folded) => ({ btn: 0, start: Array(5).fill(1000), net: [0, 0, 0, net, 0], hole: Array(5).fill([48, 44]), folded: [true, true, true, folded, true], hist: acts.map(([st, a, x]) => ({ s: 3, st, a, ...x })) })
const foldPre = board(0, [[0, "f"]], true), won = board(120, [[0, "r", { to: 22 }], [1, "b"]], false), quit = board(-60, [[0, "r", { to: 22 }], [1, "b"], [2, "f"]], true)

test("each board is sorted by how it parted from the same cards elsewhere", () => {
  const go = (h, o) => countBoard(emptyCoach(), h, 3, o, {}, BOTS, 10)
  assert.deepEqual(go(foldPre, [won]).pass, [1, -12, 144])
  assert.deepEqual(go(won, [foldPre]).enter, [1, 12, 144])
  assert.deepEqual(go(quit, [won]).quit, [1, -18, 324])
  assert.deepEqual(go(won, [quit]).hang, [1, 18, 324])
  const mixed = go(won, [foldPre, quit, won])
  assert.deepEqual([mixed.enter[0], mixed.hang[0], mixed.same], [1, 1, [1, 0, 0]])
  assert.equal(mixed.best[0].k, "hang"); assert.deepEqual(mixed.worst, [])
  // Folding everywhere is no difference, and a hand the clock played says nothing about the player.
  assert.equal(Object.keys(SITS).reduce((a, k) => a + go(foldPre, [foldPre])[k][0], 0), 0)
  assert.deepEqual(go(board(0, [[0, "f", { auto: true }]], true), [won]), emptyCoach())
})
test("the count is in big blinds, whatever the blinds are", () => {
  const small = (h) => ({ ...h, start: h.start.map((x) => x / 5), net: h.net.map((x) => x / 5), hist: h.hist.map((x) => (x.to ? { ...x, to: x.to / 5 } : x)) })
  assert.deepEqual(countBoard(emptyCoach(), small(quit), 3, [small(won)], {}, BOTS, 2), countBoard(emptyCoach(), quit, 3, [won], {}, BOTS, 10))
})
test("a first decision is checked against the chart", () => {
  const c = countBoard(emptyCoach(), foldPre, 3, [], {}, BOTS, 10)   // ace-king first in, folded
  assert.deepEqual([c.oTight, c.oLoose, c.limp], [[1, 1], [0, 0], [0, 0]])
})
test("records add up, and records from before the coach are skipped", () => {
  const a = countBoard(emptyCoach(), foldPre, 3, [won], {}, BOTS, 10), sum = addCoach(addCoach(addCoach(emptyCoach(), a, { t: "One" }), undefined), a)
  assert.deepEqual(sum.pass, [2, -24, 288]); assert.deepEqual(sum.oTight, [2, 2]); assert.equal(sum.worst[0].t, "One")
})

// Watch bots of a known type as if they were people: the advice has to name their real leaks.
const seen = {}
for (let i = 0; i < 6; i++) {
  const r = compute({ id: "x", seed: "coach" + i, format: "standard", stack: 200, bb: 2, bots: BOTS }, {}, {})
  r.orbits.forEach((o) => o.tables.forEach((t) => t.run.st.results.forEach((h) => h.hist.forEach((a) => { delete a.auto }))))
  for (const p of r.players) {
    r.orbits.forEach((o) => o.tables.forEach((t) => t.spec.seats.forEach((s) => { s.human = s.id === p.id })))
    const x = (seen[p.type] = seen[p.type] || { s: emptyStats(), c: emptyCoach() }); addStats(x.s, playerStats(r, p.id)); addCoach(x.c, playerCoach(r, p.id))
  }
}
test("known player types get advice that fits them", () => {
  const tips = (k) => advise(seen[k].s, seen[k].c).map((a) => a.name + (a.d > 0 ? "+" : "-"))
  assert.ok(tips("station").includes("afq-") && tips("station").some((x) => ["fcb-", "late-", "wtsd+", "vpip+", "fsteal-"].includes(x)), tips("station"))
  assert.ok(tips("maniac").includes("three+") && tips("maniac").some((x) => ["vpip+", "pfr+", "steal+", "afq+"].includes(x)), tips("maniac"))
  assert.ok(tips("nit").some((x) => ["vpip-", "pfr-", "fsteal+"].includes(x)), tips("nit"))
})
test("early stats are compared at the table sizes the player played", () => {
  const at = (n, did) => { const c = { ...emptyStats(), hands: 600, vpip: [did, 600] }; return { ...c, size: { [n]: c } } }
  assert.ok(baseOf("vpip", at(5, 220)) > baseOf("vpip", at(7, 220)))
  // The same VPIP is normal with five players and loose with seven.
  assert.ok(Math.abs(measure("vpip", at(5, 220), emptyCoach()).z) < 1.5); assert.ok(measure("vpip", at(7, 220), emptyCoach()).z > 3)
  assert.equal(baseOf("vpip", { ...at(5, 220), size: {} }), BASELINE.vpip)   // from before sizes were kept
})
test("a read points the right way, and stays near zero without evidence", () => {
  const r = readOf(seen.maniac.s, seen.maniac.c), none = readOf(emptyStats(), emptyCoach())
  assert.ok(r.afq > .4 && r.three > .5); assert.ok(readOf(seen.station.s, seen.station.c).fcb < -.3)
  assert.ok(Object.values(none).every((x) => x === 0)); assert.equal(measure("three", emptyStats(), emptyCoach()), null); assert.deepEqual(advise(emptyStats(), emptyCoach()), [])
  assert.deepEqual(Object.keys(BASELINE).sort(), Object.keys(TENDENCIES).sort())
})
