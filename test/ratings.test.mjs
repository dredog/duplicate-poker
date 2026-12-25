import test from "node:test"
import assert from "node:assert/strict"
import { RATING, chance, weight, botRating, rate, ratings, ratedEvent, guestKey, isGuest } from "../src/engine/ratings.js"
import { BOT_RATINGS } from "../src/engine/bot-ratings.data.js"
import { RATED } from "../src/ratings.data.js"
import { compute } from "../src/engine/tournament.js"
import { BOTS, TYPES } from "../src/engine/profiles.js"

const DAY = 864e5
// An 18-player event of Balanced bots and the given people, as { name: place }.
const event = (i, who, n = 12, bot = "balanced") => ({ id: "e" + i, name: "E" + i, at: i * DAY, bots: 5, of: 18, rows: Array.from({ length: 18 }, (_, p) => {
  const user = Object.keys(who).find((k) => who[k] === p + 1); return user ? { user, name: user, place: p + 1, n } : { bot, place: p + 1, n }
}) })
const one = (events, user = "ann", now) => ratings(events, now).find((p) => p.user === user)

test("100 points is 64%, and one performance is worth less than three games", () => {
  assert.equal(chance(100).toFixed(2), "0.64"); assert.equal(chance(200).toFixed(2), "0.76"); assert.equal(chance(0), .5)
  assert.equal(weight(1), 1); assert.ok(weight(17) > 2.6 && weight(1000) < 3)
})
test("the rating follows the place, and a middle finish against equals changes nothing", () => {
  const r = Array.from({ length: 18 }, (_, i) => one([event(1, { ann: i + 1 })]).r)
  r.forEach((x, i) => assert.ok(!i || x < r[i - 1]))
  assert.ok(Math.abs((r[8] + r[9]) / 2 - RATING.start) < 1e-9); assert.ok(r[0] - RATING.start > 100 && r[0] - RATING.start < 220)
})
test("the same place is worth more against stronger opponents and in a longer event", () => {
  assert.ok(one([event(1, { ann: 5 })]).r > one([event(1, { ann: 5 }, 12, "station")]).r)
  const at = (n) => { const e = event(1, { ann: 3 }, n); return one([e, { ...e, id: "f", at: 2 * DAY }]).dev }
  assert.ok(at(14) < at(12) && at(12) < at(9))
})
test("the range narrows with play, widens when away, and never passes a new player's", () => {
  const played = Array.from({ length: 30 }, (_, i) => event(i, { ann: 1 + (i * 7) % 18 })), a = one(played.slice(0, 3)), b = one(played)
  assert.ok(b.range < a.range && a.provisional && !b.provisional); assert.ok(b.range > 50)
  assert.ok(one(played, "ann", 400 * DAY).range > b.range); assert.ok(one(played, "ann", 1e5 * DAY).dev <= RATING.spread)
})
test("later results move it less than first ones", () => {
  const moves = one(Array.from({ length: 20 }, (_, i) => event(i, { ann: i % 2 ? 4 : 15 }))).log.map((x) => Math.abs(x.to - x.from)); assert.ok(moves[19] < moves[0] / 2)
})
test("people in one event are rated from what they were before it, whatever the order", () => {
  const e = event(1, { ann: 2, bob: 9, cat: 17 }), flip = { ...e, rows: e.rows.toReversed() }
  assert.deepEqual(ratings([e]).map((p) => p.user), ["ann", "bob", "cat"])
  ratings([e]).forEach((p, i) => assert.ok(Math.abs(p.r - ratings([flip])[i].r) < 1e-9))
  assert.deepEqual(ratings([event(2, { ann: 1 }), e, e]), ratings([e, event(2, { ann: 1 })]))
  assert.deepEqual(rate({ r: 1600, dev: 80 }, []), { r: 1600, dev: 80, expected: null, actual: null })
})
// Players of known strength, whose results are drawn the way the rating assumes. Most must end up inside their range.
test("it finds the true strength, and the range is honest", () => {
  let s = 5; const rnd = () => (s = (s * 1664525 + 1013904223) >>> 0) / 2 ** 32, norm = () => Math.sqrt(-2 * Math.log(1 - rnd())) * Math.cos(2 * Math.PI * rnd())
  const noise = 400 / Math.log(10) * Math.PI / Math.sqrt(6); let inside = 0; const N = 120
  for (let k = 0; k < N; k++) {
    const real = 1500 + 120 * norm(), events = Array.from({ length: 40 }, (_, i) => {
      const me = real + noise * norm(), place = 1 + Array.from({ length: 17 }, () => 1500 + noise * norm()).filter((x) => x > me).length; return event(i, { ann: place })
    })
    const p = one(events); if (Math.abs(p.r - real) < p.range) inside++
  }
  assert.ok(inside / N > .88, `${inside} of ${N}`)
})
test("every bot type has a rating, with Balanced at 1500, and a newer version borrows the latest one", () => {
  for (const k in TYPES) assert.ok(BOT_RATINGS[5][k] > 1200 && BOT_RATINGS[5][k] < 1700, k)
  assert.equal(botRating("balanced", 5), 1500); assert.equal(botRating("nit", 99), botRating("nit", Math.max(...Object.keys(BOT_RATINGS)))); assert.ok(botRating("fit", 1) > 1000)
})
test("an official event lists bots and people, once each and only if they played", () => {
  const t = { id: "x", seed: "rated", format: "short", stack: 200, bb: 2, bots: BOTS, imps: 2, official: true }, seat = (name, uid, at) => ({ name, pid: uid || name, ...(uid ? { uid } : {}), from: 0, at })
  const slots = { 0: seat("Ann", "a", 5), 1: seat("Ann", "a", 2), 2: seat("Guest", null, 1), 3: seat("Gone", "g", 1) }, logs = {}, cache = {}; let res
  while (!(res = compute(t, slots, logs, cache)).done) for (const x of res.current.tables) if (x.run.waiting) (logs[x.key] ||= {})[x.run.waiting.key] = x.run.waiting.id === 3 ? "A" : "c"
  const e = ratedEvent(t, slots, res), people = e.rows.filter((r) => r.user)
  const place = (id) => res.standings.find((r) => r.id === id).place
  assert.deepEqual(people.map((r) => [r.user, r.place]).sort(), [["ann", place(1)], [guestKey("Guest", "Guest"), place(2)]]); assert.equal(e.rows.filter((r) => r.bot).length, 14)
  assert.equal(ratings([e])[0].log[0].met, 15); assert.equal(ratedEvent({ ...t, official: false }, slots, res), null); assert.equal(ratedEvent(t, slots, { ...res, done: false }), null)
})
test("finishing where expected moves nothing, also in an event with a cut", () => {
  const e = event(1, { ann: 1 }), cut = (place) => ({ ...event(1, { ann: place }), rows: event(1, { ann: place }).rows.map((r) => ({ ...r, n: r.place > 12 ? 6 : 12 })) })
  assert.ok(Math.abs((one([cut(9)]).r + one([cut(10)]).r) / 2 - RATING.start) < 1e-9); assert.ok(one([cut(1)]).r < one([e]).r)
  for (const x of ratings(RATED).flatMap((p) => p.log)) assert.ok(Math.abs(x.actual - x.expected) < .3 ? Math.abs(x.to - x.from) < 6 : (x.to - x.from) * (x.actual - x.expected) > 0, JSON.stringify(x))
})
test("a guest's rating belongs to the name and the browser, and moves to an account only by a link", () => {
  const key = guestKey("p1", "Ann"); assert.ok(isGuest(key) && !isGuest("ann")); assert.equal(key, guestKey("p1", " ann "))
  assert.equal(new Set([key, guestKey("p2", "Ann"), guestKey("p1", "Bob"), "ann"]).size, 4)
  const as = (i, user, place) => { const e = event(i, { x: place }); return { ...e, rows: e.rows.map((r) => (r.user ? { ...r, user, name: "Ann" } : r)) } }
  const events = [as(1, key, 1), as(2, "ann", 12)], apart = ratings(events, undefined, {}), joined = ratings(events, undefined, { [key]: "ann" })
  assert.deepEqual(apart.map((p) => [p.user, p.guest, p.log.length]), [[key, true, 1], ["ann", false, 1]])
  assert.deepEqual(joined.map((p) => [p.user, p.guest, p.log.length]), [["ann", false, 2]]); assert.equal(joined[0].log[0].to, apart[0].r)
})
test("the recorded events make sense", () => {
  for (const e of RATED) { assert.ok(e.at && e.of >= e.rows.length); for (const r of e.rows) assert.ok((r.bot || r.user) && r.place >= 1 && r.place <= e.of && r.n > 0) }
})
