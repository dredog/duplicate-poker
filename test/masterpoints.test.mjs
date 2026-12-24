import test from "node:test"
import assert from "node:assert/strict"
import { scale, eventAwards, totals, rankOf } from "../src/engine/masterpoints.js"
import { compute, LATE } from "../src/engine/tournament.js"

const T = { id: "x", seed: "mp1", format: "standard", stack: 1000, bots: 2, official: true }
const seat = (name, uid, more) => ({ name, pid: uid || name, ...(uid ? { uid } : {}), from: 0, at: 1, ...more })
// Answer every decision the same way until the tournament ends.
function finish(slots, answer = () => "c", t = T) {
  const logs = {}, cache = {}
  for (;;) {
    const r = compute(t, slots, logs, cache); if (r.done) return r
    for (const x of r.current.tables) if (x.run.waiting) (logs[x.key] ||= {})[x.run.waiting.key] = answer(x.run.waiting, r.g)
  }
}
test("awards grow with the players who have accounts, and fall with the place", () => {
  assert.deepEqual(scale(18, 18), [.9, .63, .45, .32, .18, .15, .13])
  assert.deepEqual(scale(18, 2), [.3, .21, .15, .11, .06, .05, .04])
  assert.equal(scale(28, 28).length, 11); assert.equal(scale(28, 28)[0], 1.4); assert.equal(scale(18, 18, "special")[0], 1.8); assert.equal(scale(400, 400)[0], 2.5)
  for (let n = 1; n < 18; n++) scale(18, n).forEach((x, i, a) => assert.ok(x > 0 && x <= scale(18, n + 1)[i] && (!i || x <= a[i - 1])))
})
// Everyone sits in a seat of their own, so that every paid place belongs to someone.
const full = (uid = (i) => "u" + i) => Object.fromEntries(Array.from({ length: 18 }, (_, i) => [i, seat("P" + i, uid(i))]))
const folds = (w) => (w.id % 3 ? "c" : "f"), res = finish(full(), folds)
test("a full field pays the top seven, by place", () => {
  const a = eventAwards(T, full(), res)
  assert.equal(a.accounts, 18); assert.deepEqual(a.rows.map((r) => r.place), [1, 2, 3, 4, 5, 6, 7]); assert.deepEqual(a.rows.map((r) => r.mp), scale(18, 18))
})
test("only official, finished tournaments award, and only to accounts, which keep their real place", () => {
  assert.equal(eventAwards({ ...T, official: undefined }, full(), res).rows.length, 0); assert.equal(eventAwards(T, full(), { ...res, done: false }).rows.length, 0)
  const third = res.standings[2].id, slots = full((i) => (i === third ? "me" : null)), a = eventAwards(T, slots, res)
  assert.deepEqual(a.rows.map((r) => [r.user, r.place, r.mp]), [["p" + third, 3, scale(18, 1)[2]]])
})
test("one account in many seats is paid once, for its best place", () => {
  const a = eventAwards(T, full(() => "same"), res); assert.equal(a.accounts, 1); assert.deepEqual(a.rows.map((r) => r.place), [1])
})
test("a player the stand-in played for earns nothing and doesn't add to the field", () => {
  const slots = { 0: seat("Gone", "g"), 1: seat("Here", "h") }
  const r = finish(slots, (w) => (w.id === 0 ? "A" : "c")); assert.ok(r.orbits[1].startAuto[0])
  assert.equal(eventAwards(T, slots, r).accounts, 1)
  const late = { 1: seat("Late", "h", { from: LATE.lastOrbit }) }; assert.equal(eventAwards(T, late, finish(late)).accounts, 1)
})
test("totals add up by username and count an event once", () => {
  const e = (id, mp, place) => ({ id, rows: [{ user: "ann", name: "Ann", place, mp }] })
  assert.deepEqual(totals([e("a", .1, 1), e("b", .2, 2), e("b", .2, 2)]), [{ user: "ann", name: "Ann", mp: .3, events: 2, wins: 1 }])
  assert.deepEqual([0, .99, 1, 4, 100].map(rankOf), ["Rookie", "Rookie", "Junior Master", "Club Master", "Life Master"])
})
