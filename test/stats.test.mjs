import test from "node:test"
import assert from "node:assert/strict"
import { createOrbit, act } from "../src/engine/orbit.js"
import { runTable, compute, openSeats, fieldAfter, wholeField } from "../src/engine/tournament.js"
import { countHand, emptyStats, addStats, statValue, statRecord, playerStats, eventStats, userKey, isNewer, playerType, TAG_HANDS } from "../src/engine/stats.js"

// Six seats, button in seat 0, so seat 1 is SB, 2 is BB, 3 acts first, 5 is CO.
const spec = (key = "k", human) => ({ key, seats: Array.from({ length: 6 }, (_, id) => ({ id, name: "P" + id, type: "balanced", human: id === human })), stack: 1000, sb: 5, bb: 10, ante: 10, hands: 6 })
const play = (line) => { const st = createOrbit(spec()); line.split(" ").forEach((a) => act(st, a)); assert.equal(st.phase, "handOver", "the line should finish the hand"); return (s) => countHand(st.last, s, emptyStats()) }

test("an open, a 3-bet and a fold", () => {
  const of = play("f f r25 r80 f f f") // seat 5 opens the CO, seat 0 re-raises, everyone folds
  const co = of(5), btn = of(0), sb = of(1), utg = of(3)
  assert.deepEqual([co.vpip, co.pfr, co.steal, co.three, co.f3b], [[1, 1], [1, 1], [1, 1], [0, 0], [1, 1]])
  assert.deepEqual([btn.vpip, btn.pfr, btn.steal, btn.three], [[1, 1], [1, 1], [0, 0], [1, 1]])
  // Facing two raises is not a chance to 3-bet, and a blind is not VPIP.
  assert.deepEqual([sb.vpip, sb.three, sb.hands], [[0, 1], [0, 0], 1])
  assert.deepEqual([utg.vpip, utg.steal, utg.wtsd], [[0, 1], [0, 0], [0, 0]])
})
test("a c-bet, a call, and a showdown", () => {
  const of = play("f f f r25 f c c r30 c c c c c") // button opens, BB calls, checks and calls the flop, then it is checked down
  const b = of(0), bb = of(2)
  assert.deepEqual([b.steal, b.cbet, b.af, b.afq, b.wtsd], [[1, 1], [1, 1], [1, 0], [1, 1], [1, 1]])
  assert.deepEqual([bb.vpip, bb.pfr, bb.three, bb.fcb, bb.af, bb.afq, bb.wtsd], [[1, 1], [0, 1], [0, 1], [0, 1], [0, 1], [0, 1], [1, 1]])
  assert.ok(b.wsd[0] + bb.wsd[0] >= 1)
})
test("folding to a c-bet, and a walk", () => {
  const bb = play("f f f r25 f c c r30 f")(2)
  assert.deepEqual(bb.fsteal, [0, 1]); assert.deepEqual(play("f f f r25 f f")(2).fsteal, [1, 1]); assert.deepEqual(play("r25 f f f f f")(2).fsteal, [0, 0])
  assert.deepEqual([bb.fcb, bb.afq, bb.wtsd, bb.wsd], [[1, 1], [0, 1], [0, 1], [0, 0]])
  assert.equal(play("f f f f f")(2).hands, 0)
})
test("checking the big blind is not VPIP, and a limp is", () => {
  const of = play("c f f f f c c c c c c c")
  assert.deepEqual([of(2).vpip, of(3).vpip, of(3).pfr, of(3).af], [[0, 1], [1, 1], [0, 1], [0, 0]])
})
test("hands the clock or the autopilot played are left out", () => {
  for (const v of ["t", "A"]) {
    const s = spec("auto", 3), acts = {}
    let r, n = 0
    while (!(r = runTable(s, acts, {})).done) { assert.ok(++n < 200); acts[r.waiting.key] = Object.keys(acts).length ? "f" : v }
    const c = emptyStats(); r.st.results.forEach((h) => countHand(h, 3, c))
    // After "A" the autopilot keeps the seat for the rest of the orbit.
    if (v === "A") assert.equal(c.hands, 0)
    else assert.equal(c.hands, r.st.results.filter((h) => h.hist.some((x) => x.s === 3)).length - 1)
  }
})
test("a whole tournament adds up, for people only and only from when they joined", () => {
  const t = { id: "x", seed: "stats", format: "standard", stack: 1000 }, [a, b] = openSeats(t, {}), cache = {}, logs = {}
  const slots = { [a]: { name: " Ann  Lee ", pid: "a", from: 0 }, [b]: { name: "Bo", pid: "b", from: 1 } }
  let res, n = 0, early
  while (!(res = compute(t, slots, logs, cache)).done) {
    assert.ok(++n < 3000)
    if (res.g === 1 && !early) early = statRecord(t, res, a, 1)
    const w = res.current.tables.find((x) => !x.run.done)
    ;(logs[w.key] = logs[w.key] || {})[w.run.waiting.key] = n % 5 ? "c" : "f"
  }
  const ann = statRecord(t, res, a, 2), bo = playerStats(res, b)
  assert.equal(ann.user, "ann lee"); assert.equal(userKey("ANN Lee"), "ann lee")
  assert.ok(ann.hands > 20 && ann.hands <= 66 && bo.hands <= 60)
  assert.ok(ann.pfr[0] === 0 && ann.vpip[1] <= ann.hands && statValue(ann, "vpip") > .4)
  assert.equal(playerStats(res, openSeats(t, slots)[0]).hands, 0) // a bot
  assert.ok(ann.place > 0 && isNewer(ann, early) && !isNewer(early, ann) && !isNewer({ ...ann, hands: 99 }, ann))
  // The standings opened during play: everyone's stats, bots included, up to the orbit asked for.
  const all = eventStats(res), first = eventStats(res, 1), bot = openSeats(t, slots)[0]
  assert.equal(Object.keys(all).length, 18)
  assert.deepEqual([all[a].vpip, all[a].hands, all[b].hands], [ann.vpip, ann.hands, bo.hands])
  assert.ok(all[bot].hands > 25 && first[bot].hands <= 6 && first[b].hands === 0)
  assert.deepEqual(fieldAfter(res, 6).map((r) => r.id), res.orbits[5].standings.map((r) => r.id))
  assert.deepEqual(fieldAfter(res, 12).map((r) => [r.id, r.place, r.pct]), wholeField(res).map((r) => [r.id, r.place, r.pct]))
  const sum = [ann, early].reduce(addStats, emptyStats()); assert.equal(sum.vpip[1], ann.vpip[1] + early.vpip[1])
})
test("a player type needs enough hands and follows VPIP, PFR and aggression", () => {
  const p = (vpip, pfr, limp, afq, hands = TAG_HANDS) => ({ ...emptyStats(), hands, vpip: [vpip, 100], pfr: [pfr, 100], limp: [limp, 100], afq: [afq, 100] })
  assert.equal(playerType(p(45, 32, 4, 73, TAG_HANDS - 1)), null)
  assert.deepEqual([p(45, 32, 4, 73), p(17, 10, 2, 42), p(42, 8, 15, 20), p(41, 7, 40, 27), p(25, 17, 3, 56), p(31, 19, 4, 49)].map(playerType), ["maniac", "nit", "station", "limper", "tag", "balanced"])
})
