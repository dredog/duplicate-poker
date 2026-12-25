import test from "node:test"
import assert from "node:assert/strict"
import { rngFrom } from "../src/engine/cards.js"
import { act, legal, startHand, createOrbit } from "../src/engine/orbit.js"
import { decide } from "../src/engine/bots.js"
import { makeGame, gameSpec, replay, scoreGame, mergeLog, orbitCount, dealsInOrbit, mySeatIn, newCode, isCode, isGame, GAME_SEATS, gameStats } from "../src/engine/games.js"

import { BOTS } from "../src/engine/profiles.js"
import { isNewer } from "../src/engine/stats.js"
const game = (deals, seed = "g1") => makeGame({ id: "ABCDEF", seed, deals, stack: 200 })
// Play one orbit the way the page does. `pick` chooses for the person.
function playOrbit(t, o, pick) {
  const st = createOrbit(gameSpec(t, o)), me = mySeatIn(st); let log = ""
  while (!st.done) {
    if (st.phase !== "play") { startHand(st); continue }
    const a = st.toAct === me ? pick(st) : decide(st); act(st, a); log += a + ","
  }
  return { st, log }
}
const wild = (seed) => { const r = rngFrom(seed); return (st) => { const x = r(), L = legal(st); return x < .3 ? "f" : x < .75 ? "c" : x < .95 ? "r" + L.min : "r" + L.max } }
const playAll = (t, pick, n = orbitCount(t)) => Object.fromEntries(Array.from({ length: n }, (_, o) => ["o" + o, playOrbit(t, o, pick).log]))

test("a deal count that isn't whole orbits gets a shorter last orbit", () => {
  for (const d of [6, 12, 20, 25, 120]) {
    const t = game(d), parts = Array.from({ length: orbitCount(t) }, (_, o) => dealsInOrbit(t, o))
    assert.equal(parts.reduce((a, b) => a + b, 0), d); assert.ok(parts.slice(0, -1).every((x) => x === GAME_SEATS))
    assert.equal(playOrbit(t, parts.length - 1, wild("x")).st.results.length, parts.at(-1))
  }
})
test("every player meets the same bots, seat and cards", () => {
  const t = game(18); assert.ok(isGame(t)); assert.equal(t.opponents.length, 5); assert.equal(gameSpec(t, 0).bots, BOTS)
  for (let o = 0; o < 3; o++) {
    const a = playOrbit(t, o, wild("a")).st, b = playOrbit(t, o, wild("b")).st
    assert.deepEqual(a.spec, b.spec); assert.equal(mySeatIn(a), mySeatIn(b))
    a.results.forEach((h, i) => { assert.deepEqual(h.hole, b.results[i].hole); assert.deepEqual(h.board, b.results[i].board) })
  }
})
test("a saved log rebuilds the orbit without asking the bots, and part of one resumes mid-hand", () => {
  for (let i = 0; i < 40; i++) {
    const t = game(6, "r" + i), { st, log } = playOrbit(t, 0, wild("w" + i))
    const changed = { ...t, opponents: t.opponents.map((b) => ({ ...b, type: "removed-type" })) }
    const again = replay(changed, 0, log); assert.ok(again.done); assert.deepEqual(again.chips, st.chips); assert.deepEqual(again.results, st.results)
    const cut = log.split(",").slice(0, 7).join(",") + ",", part = replay(t, 0, cut); assert.equal(part.done, false); assert.equal(part.phase, "play")
  }
})
test("logs only ever grow, and a different line is refused", () => {
  assert.equal(mergeLog(undefined, "f,"), "write"); assert.equal(mergeLog("f,", "f,c,"), "write")
  assert.equal(mergeLog("f,c,", "f,"), "keep"); assert.equal(mergeLog("f,r2,", "f,r20,"), "clash")
})
test("players are scored per orbit, short orbits count for less, and unfinished players have no place", () => {
  const t = game(20), slots = {}, logs = {}
  for (const k of ["a", "b", "c"]) { slots[k] = { name: k, pid: k, at: 1 }; logs[k] = playAll(t, wild(k)) }
  slots.d = { name: "d", pid: "d", at: 2 }; logs.d = playAll(t, wild("d"), 1); slots.e = { name: "e", pid: "e", at: 3 }
  const r = scoreGame(t, slots, logs), by = Object.fromEntries(r.players.map((p) => [p.key, p]))
  assert.equal(r.finished, 3); assert.deepEqual(r.players.slice(0, 3).map((p) => p.place), [1, 2, 3])
  assert.equal(by.d.place, undefined); assert.equal(by.d.played, 6); assert.equal(by.e.played, 0); assert.equal(by.e.pct, null)
  assert.equal(by.a.scores[0].of, 3); assert.equal(by.a.scores[1].of, 2)
  for (let o = 0; o < 4; o++) { const s = r.players.map((p) => p.scores[o]).filter(Boolean); assert.ok(Math.abs(s.reduce((x, y) => x + y.pct, 0) - s.length / 2) < 1e-9) }
  for (const p of r.players) assert.ok(Math.abs(p.imps - p.scores.reduce((x, s) => x + (s ? s.imps : 0), 0)) < 1e-9)
  assert.deepEqual(r.players.map((p) => p.impPlace > 0), [true, true, true, false, false])
  const w = [6, 6, 6, 2]; assert.ok(Math.abs(by.b.pct - by.b.scores.reduce((x, s, o) => x + s.pct * w[o], 0) / 20) < 1e-9)
})
test("new games are decided by points, and games saved before them by matchpoints", () => {
  const now = game(36, "order"), { imps, win, ...old } = now, slots = {}, logs = {}; assert.equal(imps, 2)
  for (const k of ["a", "b", "c", "d", "e"]) { slots[k] = { name: k, pid: k, at: 1 }; logs[k] = playAll(now, wild(k)) }
  const sorted = (t, f) => { const v = scoreGame(t, slots, logs).players.map(f); assert.ok(v.every((x, i) => !i || v[i - 1] >= x - 1e-9), v.join()) }
  sorted(now, (p) => p.pts); sorted({ ...old, imps }, (p) => p.imps); sorted(old, (p) => p.pct)
})
test("one player alone has no score yet", () => {
  const t = game(6), r = scoreGame(t, { a: { name: "a", pid: "a" } }, { a: playAll(t, wild("a")) })
  assert.equal(r.players[0].pct, null); assert.equal(r.players[0].done, true)
})
test("codes are recognised", () => { for (let i = 0; i < 200; i++) assert.ok(isCode(newCode())); assert.ok(!isCode("dec24-10pm") && !isCode("lobby")) })
test("stats count every finished orbit, and a score only once someone else has played", () => {
  const t = game(12), logs = { a: playAll(t, wild("a")), b: playAll(t, wild("b"), 1) }, slots = { a: { name: "Ann  B", pid: "a" }, b: { name: "b", pid: "b" } }
  const alone = gameStats(t, scoreGame(t, { a: slots.a }, logs).players[0], 5), both = gameStats(t, scoreGame(t, slots, logs).players.find((p) => p.key === "a"), 6)
  assert.equal(alone.user, "ann b"); assert.equal(alone.orbits, 0); assert.equal(both.orbits, 1); assert.equal(both.done, true)
  assert.ok(alone.hands > 0 && alone.hands <= 12 && alone.hands === both.hands); assert.ok(isNewer(both, alone) && !isNewer(alone, both))
})
test("the coach compares stand-alone games with the same boards at other players' tables", () => {
  const t = game(12), logs = { a: playAll(t, wild("a")), b: playAll(t, wild("b"), 1) }, slots = { a: { name: "a", pid: "a" }, b: { name: "b", pid: "b" } }
  const coach = (r, k) => gameStats(t, r.players.find((p) => p.key === k), 5, r.players).coach, r = scoreGame(t, slots, logs)
  const a = coach(r, "a"), b = coach(r, "b"), alone = coach(scoreGame(t, { a: slots.a }, logs), "a")
  assert.ok(a.all[0] > 0 && a.all[0] <= 6)                      // b has finished one orbit only
  assert.deepEqual([a.all[0], a.all[1]], [b.all[0], -b.all[1] || 0])  // one's gain is the other's loss
  assert.equal(alone.all[0], 0); assert.ok(alone.oTight[1] + alone.oLoose[1] > 0)
})
