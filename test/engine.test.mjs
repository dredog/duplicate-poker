import test from "node:test"
import assert from "node:assert/strict"
import { evaluate, rngFrom, shuffle, newDeck, handName, deal } from "../src/engine/cards.js"
import { createOrbit, startHand, act, legal } from "../src/engine/orbit.js"
import { decide, drawOuts, handPct } from "../src/engine/bots.js"
import { compute, scoreSeat, cutsIn, wholeField, FORMATS, runTable, boardsIn, actKey, openSeats, LATE, awayState, showsTypes } from "../src/engine/tournament.js"
import { TYPES, STANDIN, BOTS, typeName, drawTypes } from "../src/engine/profiles.js"
import { CHARTS2, hands } from "../src/engine/charts.tournament.js"
import { createHash } from "node:crypto"
import { packResult, savedResult } from "../src/engine/result.js"

// The old app's evaluator, kept here as an independent check.
const rank5 = (cards) => {
  const v = cards.map((c) => (c >> 2) + 2).sort((a, b) => b - a), fl = cards.every((c) => (c & 3) === (cards[0] & 3)), cnt = {}
  v.forEach((x) => { cnt[x] = (cnt[x] || 0) + 1 })
  const g = Object.entries(cnt).map(([x, c]) => [c, +x]).sort((a, b) => b[0] - a[0] || b[1] - a[1])
  const wheel = v.join() === "14,5,4,3,2", str = (v[0] - v[4] === 4 && new Set(v).size === 5) || wheel, sh = wheel ? 5 : v[0]
  if (fl && str) return [8, sh]; if (g[0][0] === 4) return [7, g[0][1], g[1][1]]; if (g[0][0] === 3 && g[1][0] === 2) return [6, g[0][1], g[1][1]]
  if (fl) return [5, ...v]; if (str) return [4, sh]; if (g[0][0] === 3) return [3, ...g.map((x) => x[1])]
  if (g[0][0] === 2 && g[1][0] === 2) return [2, ...g.map((x) => x[1])]; if (g[0][0] === 2) return [1, ...g.map((x) => x[1])]; return [0, ...v]
}
const cmp = (a, b) => { for (let i = 0; i < Math.max(a.length, b.length); i++) { const d = (a[i] || 0) - (b[i] || 0); if (d) return Math.sign(d) } return 0 }
const best7 = (cs) => { let b = [0]; for (let i = 0; i < 7; i++) for (let j = i + 1; j < 7; j++) { const r = rank5(cs.filter((_, k) => k !== i && k !== j)); if (cmp(r, b) > 0) b = r } return b }

test("evaluator agrees with a brute-force check", () => {
  const r = rngFrom("ev")
  for (let i = 0; i < 6000; i++) {
    const d = shuffle(newDeck(), r), b = d.slice(4, 9), x = [...d.slice(0, 2), ...b], y = [...d.slice(2, 4), ...b]
    assert.equal(Math.sign(evaluate(x.slice(0, 2), b) - evaluate(y.slice(0, 2), b)), cmp(best7(x), best7(y)), `${x} ${y}`)
  }
})
const C = (s) => s.split(" ").map((c) => "23456789TJQKA".indexOf(c[0]) * 4 + "shdc".indexOf(c[1]))
test("draws are counted properly", () => {
  assert.equal(drawOuts(C("8s 7h"), C("9d 6c 2s")), 8)   // open-ended
  assert.equal(drawOuts(C("8s 7h"), C("Td 6c 2s")), 4)   // gutshot
  assert.equal(drawOuts(C("As 7s"), C("Ks 6s 2d")), 9)   // flush draw
  assert.equal(drawOuts(C("Ah Kd"), C("8s 7c 2d")), 0)
  assert.ok(handPct(C("As Ah")) < .01 && handPct(C("7s 2h")) > .8)
  assert.equal(handName(evaluate(C("As 2h"), C("3d 4c 5s Kd Kh"))), "Straight")
})
const spec = (key, n = 6, type = "balanced") => ({ key, seats: Array.from({ length: n }, (_, id) => ({ id, name: "P" + id, type })), stack: 1000, sb: 5, bb: 10, ante: 10, hands: n })

test("random play never creates or loses chips and always ends", () => {
  const r = rngFrom("fuzz")
  for (let i = 0; i < 1500; i++) {
    const n = 5 + i % 3, st = createOrbit(spec("z" + i, n)); let guard = 0
    while (!st.done) {
      assert.ok(++guard < 2000)
      if (st.phase !== "play") { assert.equal(st.chips.reduce((a, b) => a + b, 0), n * 1000); assert.ok(st.chips.every((c) => c >= 0)); startHand(st); continue }
      const L = legal(st), x = r(); assert.ok(st.chips[st.toAct] > 0)
      act(st, x < .2 ? "f" : x < .65 ? "c" : "r" + Math.round(L.min + (x > .9 ? 1 : r() * .3) * (L.max - L.min)))
    }
    assert.equal(st.results.length, n)
  }
})
test("a busted player does not force a showdown", () => {
  const st = createOrbit(spec("b"))
  st.chips[2] = 0; st.chips[3] = 2000; startHand(st)
  while (st.phase === "play") act(st, legal(st).toCall ? "f" : "c")
  assert.equal(st.last.showdown, false); assert.equal(st.last.wins.filter((w) => w > 0).length, 1)
})
test("nobody is asked to act against players who are all in", () => {
  const st = createOrbit(spec("allin", 5)); act(st, "r1000"); act(st, "f"); act(st, "f"); act(st, "c"); act(st, "f")
  assert.equal(st.phase, "handOver"); assert.equal(st.last.showdown, true)
})
test("same deal at every table and the same bots answer the same way", () => {
  assert.deepEqual(deal("x|h1", 6), deal("x|h1", 6)); assert.notDeepEqual(deal("x|h1", 6).hole, deal("x|h2", 6).hole)
  const a = runTable(spec("q"), {}, {}), b = runTable(spec("q"), {}, {}); assert.deepEqual(a.st.results, b.st.results)
})
const T = (format, seed = "s1") => ({ id: "x", seed, format, stack: 1000 })
test("formats have the advertised size and every table in a stage is the same size", () => {
  assert.equal(boardsIn(FORMATS.standard), 66); assert.equal(boardsIn(FORMATS.long), 88); assert.equal(boardsIn(FORMATS.three), 95)
  for (const f in FORMATS) {
    const F = FORMATS[f], r = compute(T(f), {}, {}); assert.ok(r.done)
    assert.deepEqual(r.standings.map((s) => s.place), Array.from({ length: F.size }, (_, i) => i + 1))
    r.orbits.forEach((o) => {
      const ids = o.plan.flat(); assert.equal(new Set(ids).size, o.S.tables * o.S.seats)
      assert.ok(o.tables.every((t) => t.spec.seats.length === o.S.seats && t.run.st.results.length === o.S.seats))
      // Matchpoints in a seat always share out evenly.
      const sum = ids.reduce((a, id) => a + o.score[id].pct, 0); assert.ok(Math.abs(sum - ids.length / 2) < 1e-9)
    })
  }
})
test("a tournament replays the same from its log, with people, clocks and a late entry", () => {
  const t = T("standard", "live"), slots = {}, logs = {}, seats = openSeats(t, {}), r = rngFrom("ppl")
  slots[seats[0]] = { name: "Ann", pid: "a", from: 0 }; slots[seats[1]] = { name: "Bo", pid: "b", from: 0 }
  let cache = {}, n = 0, res
  while (!(res = compute(t, slots, logs, cache)).done) {
    assert.ok(++n < 3000)
    if (res.g === 1 && !slots[seats[2]]) { slots[seats[2]] = { name: "Late", pid: "c", from: 2 }; continue }
    const w = res.current.tables.find((x) => !x.run.done), x = r()
    const v = w.run.waiting.id === seats[1] && res.g < 2 ? (w.run.outs[seats[1]] ? "A" : "t") : x < .5 ? "f" : x < .9 ? "c" : "r60"
    if (res.g === 2 && slots[seats[1]].back == null) slots[seats[1]].back = 3
    ;(logs[w.key] = logs[w.key] || {})[w.run.waiting.key] = v
  }
  assert.deepEqual(compute(t, slots, logs, {}).standings, res.standings)
  assert.deepEqual(res.players[seats[2]].pct.slice(0, 2), [LATE.missedPct, LATE.missedPct])
})
test("a finished tournament's kept result matches and survives in the log", () => {
  const t = { id: "k", seed: "keep", format: "standard", stack: 1000, live: true }, res = compute(t, {}, {})
  const logs = { result: { final: packResult(res) } }, kept = savedResult(logs)
  assert.deepEqual(kept.rows.map((r) => [r.id, r.place, r.pct]), res.standings.map((r) => [r.id, r.place, r.pct]))
  assert.deepEqual(compute(t, {}, logs).standings, res.standings)   // the extra entry changes nothing in play
  assert.equal(savedResult({}), null)
})
// A tournament without a bot version was set up before versions existed and must keep its exact results.
// If one of these fails, a change reached the old bots: give the change a new version instead of updating the value.
test("tournaments from before bot versions keep their results", () => {
  const sum = (r) => createHash("sha256").update(JSON.stringify(r.standings.map((s) => [s.id, s.type, s.pct, s.diff, s.place]))).digest("hex").slice(0, 16)
  assert.equal(sum(compute(T("three", "gold-three"), {}, {})), "547f5aef660f4292")
  // Version 2, from before Loose Aggressive and the larger share of Balanced bots.
  assert.equal(sum(compute({ id: "x", seed: "gold-two", format: "standard", stack: 200, bb: 2, bots: 2 }, {}, {})), "3110aef325e30d90")
  // Version 4, from before Balanced weighed its choices and Nearly Balanced was added.
  assert.equal(sum(compute({ id: "x", seed: "gold-four", format: "standard", stack: 200, bb: 2, bots: 4, imps: 2 }, {}, {})), "9a5964ec4aca9caa")
  assert.equal(sum(compute({ id: "x", seed: "gold-four", format: "standard", stack: 200, bb: 2, bots: 5, imps: 2 }, {}, {})), "1f7a88db5c3cf0ba")
  // One person who times out and is then played by the old stand-in, Balanced.
  const t = T("standard", "gold-standard"), id = openSeats(t, {})[0], slots = { [id]: { name: "Ann", pid: "a", from: 0 } }, logs = {}, cache = {}
  let r; while (!(r = compute(t, slots, logs, cache)).done) { const w = r.current.tables.find((x) => !x.run.done); (logs[w.key] = logs[w.key] || {})[w.run.waiting.key] = w.run.outs[id] ? "A" : "t" }
  assert.equal(sum(r), "3adf35a9798b8add")
})
test("Balanced bots know the same at every table, and learn people only from finished orbits", () => {
  // One person who calls everything, once with bot types shown and once with them hidden.
  const play = (o) => { const t = { id: "x", seed: "learn", format: "open", stack: 200, bb: 2, bots: 6, imps: 2, win: 1, ...o }, id = openSeats(t, {})[0], slots = { [id]: { name: "Ann", pid: "a", from: 0 } }, logs = {}, cache = {}
    let r; while (!(r = compute(t, slots, logs, cache)).done) { const w = r.current.tables.find((x) => !x.run.done); (logs[w.key] = logs[w.key] || {})[w.run.waiting.key] = "c" }
    assert.deepEqual(compute(t, slots, logs, {}).standings, r.standings)   // a page that opens later works out the same
    return { r, id } }
  const { r, id } = play(), reads = (o) => o.tables.map((x) => x.spec.reads[id]).find(Boolean)
  assert.equal(reads(r.orbits[0]).loose, 0); assert.ok(reads(r.orbits[11]).loose > .05 && reads(r.orbits[11]).lead < -.5 && reads(r.orbits[11]).open < .7)
  const sum = (x) => createHash("sha256").update(JSON.stringify(x.standings.map((s) => [s.id, s.type, s.pct, s.diff, s.place]))).digest("hex").slice(0, 16)
  // Version 6. If this fails, give the change a new version instead of updating the value.
  assert.deepEqual([sum(r), sum(play({ reveal: false }).r)], ["667f856bf7383d3b", "bd88301dcba7a9c8"])
})
test("new tournaments never draw Fit or Fold or the stand-in, and draw Balanced most", () => {
  assert.ok(!("fit" in TYPES) && !(STANDIN in TYPES)); assert.equal(typeName("fit"), "Fit or Fold")
  const n = {}; for (let i = 0; i < 300; i++) drawTypes(18, rngFrom("d" + i), BOTS).forEach((k) => { n[k] = (n[k] || 0) + 1 })
  assert.deepEqual(Object.keys(n).sort(), Object.keys(TYPES).sort())
  const order = Object.keys(n).sort((a, b) => n[b] - n[a]); assert.equal(order[0], "balanced"); assert.ok(Math.abs(n.balanced / (300 * 18) - .4) < .02); assert.deepEqual(order.slice(1, 5).sort(), ["maniac", "nearly", "nit", "station"])
})
test("someone away is played by the stand-in in new tournaments", () => {
  const seats = spec("away").seats.map((s) => ({ ...s, human: s.id === 3 })), run = (o) => runTable({ ...spec("away"), seats, ...o }, {}, { 3: true }).st.results
  const as = (type, o) => runTable({ ...spec("away"), seats: seats.map((s) => ({ ...s, human: false, type: s.id === 3 ? type : s.type })), ...o }, {}, {}).st.results
  assert.deepEqual(run({ bots: BOTS }), as(STANDIN, { bots: BOTS })); assert.deepEqual(run({}), as("balanced", {}))
})
test("charts are complete and never add up to more than 100%", () => {
  assert.equal(hands("22+").size, 13); assert.equal(hands("A2s+").size, 12); assert.equal(hands("KTo+").size, 3); assert.equal(hands("A2s-A7s").size, 6); assert.equal(hands("55-66,98s").size, 3)
  for (const k in CHARTS2) { const [r, c] = CHARTS2[k]; assert.equal(r.length, 169, k); assert.equal(c.length, 169, k); for (let i = 0; i < 169; i++) assert.ok(r.charCodeAt(i) + c.charCodeAt(i) - 130 <= 20, k + i) }
  for (const s of ["UTG+1", "LJ", "HJ", "CO", "BTN", "SB"]) for (const d of [10, 20, 40, 100]) assert.ok(CHARTS2[`${d}|open|${s}`])
})
test("cuts and the whole field are listed while later stages are played", () => {
  assert.deepEqual(cutsIn(FORMATS.standard).map((c) => c.at), [10])
  assert.deepEqual(cutsIn(FORMATS.three).map((c) => c.at), [18, 10])
  const t = { id: "c", seed: "cuts", format: "three", stack: 1000 }
  for (const [stop, left] of [[3, 28], [7, 18], [12, 10]]) {
    const r = compute(t, {}, {}, {}, stop), all = wholeField(r)
    assert.equal(r.standings.length, left); assert.equal(all.length, 28)
    assert.deepEqual(all.map((x) => x.place), Array.from({ length: 28 }, (_, i) => i + 1))
  }
})

test("the most matchpoints in an orbit is one for every other table", async () => {
  const { FORMATS, maxMps, orbitsIn } = await import("../src/engine/tournament.js")
  assert.deepEqual(maxMps(FORMATS.standard), [2, 2, 2, 2, 2, 2, 1, 1, 1, 1, 1, 1])
  for (const f of Object.values(FORMATS)) assert.equal(maxMps(f).length, orbitsIn(f))
})
test("without a cut everyone plays every orbit, meets everyone and sits in each seat twice", () => {
  const F = FORMATS.open, t = { id: "o", seed: "open", format: "open", stack: 1000, bots: 2, rev: "n" }, r = compute(t, {}, {})
  assert.equal(boardsIn(F), 72); assert.deepEqual(cutsIn(F), []); assert.ok(r.done && r.standings.length === 18 && r.standings.every((x) => x.n === 12))
  assert.deepEqual(r.standings.map((x) => x.id), r.orbits[11].standings.map((x) => x.id))
  for (let a = 0; a < 18; a++) {
    const met = {}, seats = {}
    for (const o of r.orbits) { seats[o.score[a].seat] = (seats[o.score[a].seat] || 0) + 1; for (const b of o.plan[o.score[a].seat]) if (b !== a) met[b] = (met[b] || 0) + 1 }
    assert.equal(Object.keys(met).length, 17); assert.ok(Object.values(met).every((n) => n <= 2)); assert.deepEqual(Object.values(seats), [2, 2, 2, 2, 2, 2])
  }
})
test("moves and results from before a format change are left out", () => {
  const t = { id: "v", seed: "rev", format: "open", stack: 1000, bots: 2, rev: "n", live: true }, slots = { 4: { name: "Ann", pid: "a", from: 0 } }
  const w = compute(t, slots, {}).current.tables.find((x) => x.run.waiting), old = w.key.slice(1); assert.equal(w.key[0], "n")
  assert.equal(compute(t, slots, { [old]: { [w.run.waiting.key]: "f" } }).current.tables.find((x) => x.run.waiting).run.waiting.key, w.run.waiting.key)
  assert.equal(savedResult({ result: { final: "{}" } }, t), null); assert.ok(savedResult({ nresult: { final: "{}" } }, t))
})
test("a replaced player is told at once, and coming back lets them play the very next orbit", () => {
  const t = { id: "gone", seed: "gone", format: "open", bots: 2 }, slots = { 4: { name: "Ann", pid: "a", from: 0 }, 9: { name: "Bob", pid: "b", from: 0 } }, logs = {}, cache = {}
  const step = (r, v) => { const x = r.current.tables.find((y) => y.run.waiting && (v !== "A" || y.run.waiting.id === 4)); (logs[x.key] ||= {})[x.run.waiting.key] = v; return compute(t, slots, logs, cache) }
  let r = compute(t, slots, logs, cache); assert.equal(awayState(t, r, slots, 4), null)
  while (!awayState(t, r, slots, 4)) r = step(r, r.current.tables.some((x) => x.run.waiting?.id === 4) ? "A" : "c")
  assert.equal(r.g, 0); assert.deepEqual(awayState(t, r, slots, 4), { back: 0, can: true }); assert.equal(awayState(t, r, slots, 9), null)
  const gone = { ...slots }
  slots[4] = { ...slots[4], back: r.g + 1 }; r = compute(t, slots, logs, cache)
  assert.deepEqual(awayState(t, r, slots, 4), { back: 1, can: true })
  while (r.g === 0) r = step(r, "c")
  assert.equal(awayState(t, r, slots, 4), null); assert.ok(!r.current.startAuto[4])
  assert.deepEqual(awayState(t, compute(t, gone, logs, cache), gone, 4), { back: 0, can: true })
  // In the last orbit there is nothing left to come back for.
  let q = compute(t, gone, logs, cache); while (!q.done && q.g < 11) { const x = q.current.tables.find((y) => y.run.waiting); (logs[x.key] ||= {})[x.run.waiting.key] = "c"; q = compute(t, gone, logs, cache) }
  assert.deepEqual(awayState(t, q, gone, 4), { back: 0, can: false })
})
test("bots' player types are shown unless that was turned off", () => {
  assert.deepEqual([{}, { reveal: true }, { reveal: false }].map(showsTypes), [true, true, false])
})
test("new events play 1 and 2 with 200 chips, and events saved without bb keep 5 and 10", () => {
  const t = { id: "b", seed: "chips", format: "standard", bots: 2 }
  const now = compute({ ...t, stack: 200, bb: 2 }, {}, {}), old = compute({ ...t, stack: 1000 }, {}, {})
  const spec = (r) => { const { sb, bb, ante, stack } = r.orbits[0].tables[0].run.st.spec; return [sb, bb, ante, stack] }
  assert.deepEqual(spec(now), [1, 2, 2, 200]); assert.deepEqual(spec(old), [5, 10, 10, 1000])
  for (const [r, stack] of [[now, 200], [old, 1000]]) for (const o of r.orbits) for (const x of o.tables) {
    assert.equal(x.run.st.chips.reduce((a, b) => a + b, 0), stack * o.S.seats); assert.ok(x.run.st.chips.every(Number.isInteger))
  }
  // Scores against the field are in big blinds, so both sizes of chips give the same kind of numbers.
  assert.deepEqual(scoreSeat([236, 264, 174], 2), scoreSeat([1180, 1320, 870], 10))
})
test("a short tournament plays 44 boards with a cut to 10", async () => {
  const { lateUntil } = await import("../src/engine/tournament.js"), F = FORMATS.short
  assert.equal(boardsIn(F), 44); assert.equal(cutsIn(F)[0].at, 10); assert.equal(lateUntil(F), 2); assert.equal(lateUntil(FORMATS.standard), 2); assert.equal(lateUntil(FORMATS.open), 2)
  const r = compute({ id: "s", seed: "short", format: "short", stack: 200, bb: 2, bots: 2, rev: "s" }, {}, {})
  assert.ok(r.done); assert.equal(r.orbits.length, 8); assert.equal(r.standings.length, 18)
})
