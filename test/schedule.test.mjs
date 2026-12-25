import test from "node:test"
import assert from "node:assert/strict"
import { SCHEDULED, dailyOn, isDaily, official } from "../src/schedule.js"
import { compute, boardsIn, cutsIn, CHOICES, FORMATS } from "../src/engine/tournament.js"
import { MOVES } from "../src/engine/movements.js"

test("the daily tournament starts at 10 PM Eastern, in winter and in summer", () => {
  assert.equal(new Date(dailyOn("2026-12-25").startAt).toISOString(), "2026-12-26T03:00:00.000Z")
  assert.equal(new Date(dailyOn("2027-07-04").startAt).toISOString(), "2027-07-05T02:00:00.000Z")
  for (let d = Date.UTC(2026, 11, 25); d < Date.UTC(2028, 0, 1); d += 864e5) { const day = new Date(d).toISOString().slice(0, 10)
    assert.equal(new Date(dailyOn(day).startAt).toLocaleString("sv", { timeZone: "America/New_York" }), day + " 22:00:00") }
})
test("the list ends with the next daily tournament, and each day has its own cards", () => {
  const at = (iso) => official(Date.parse(iso)).filter(isDaily).map((t) => t.id)
  assert.deepEqual(at("2026-12-25T09:00Z"), ["daily-2026-12-25"])
  assert.deepEqual(at("2026-12-26T02:59Z"), ["daily-2026-12-25"])
  assert.deepEqual(at("2026-12-26T03:00Z"), ["daily-2026-12-25", "daily-2026-12-26"])
  assert.equal(official(Date.parse("2027-03-01T12:00Z"), 7).filter(isDaily).length, 8)
  assert.equal(dailyOn("2026-12-24"), null); assert.ok(official().includes(SCHEDULED[0]))
  assert.equal(new Set(["2026-12-25", "2026-12-26"].map((d) => dailyOn(d).seed)).size, 2)
})
test("lengths to choose from: 72, 54 and 112 boards", () => {
  assert.deepEqual(Object.values(CHOICES).map((f) => [f.name, f.size, boardsIn(f), cutsIn(f).map((c) => c.at).join()]), [["Standard", 18, 72, ""], ["Short", 18, 54, ""], ["Extended", 24, 112, "16"]])
  assert.equal(new Set(Object.values(FORMATS).map((f) => f.name)).size, Object.keys(FORMATS).length)
  const r = compute({ id: "e", seed: "eight", format: "extended", stack: 200, bb: 2, bots: 5, imps: 2 }, {}, {})
  assert.ok(r.done); assert.equal(r.orbits.length, 14); assert.deepEqual(r.standings.map((x) => x.n), [...Array(16).fill(14), ...Array(8).fill(7)])
  assert.ok(r.orbits.every((o) => o.tables.every((x) => x.spec.seats.length === 8 && x.run.st.results.length === 8)))
})
test("72 boards with a cut to 12: 6 orbits at 3 tables of 6, then 6 at 2 tables of 6", () => {
  const F = FORMATS.cut12, r = compute({ id: "c", seed: "cut12", format: "cut12", stack: 200, bb: 2, bots: 6, imps: 2, win: 1 }, {}, {})
  assert.equal(boardsIn(F), 72); assert.deepEqual(cutsIn(F), [{ stage: 0, at: 12 }]); assert.ok(!CHOICES.cut12)
  assert.ok(r.done); assert.deepEqual(r.standings.map((x) => x.n), [...Array(12).fill(12), ...Array(6).fill(6)])
  assert.deepEqual(r.orbits.map((o) => o.tables.map((x) => x.spec.seats.length).join()), [...Array(6).fill("6,6,6"), ...Array(6).fill("6,6")])
  // Everyone plays every seat once in the second stage.
  const seats = Array.from({ length: 12 }, () => new Set()); MOVES["2x6x6"].forEach((R) => R.forEach((row, s) => row.forEach((p) => seats[p].add(s))))
  assert.ok(seats.every((x) => x.size === 6))
})
