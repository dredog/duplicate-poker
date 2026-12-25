import test from "node:test"
import assert from "node:assert/strict"
const mem = new Map()
globalThis.localStorage = { getItem: (k) => mem.get(k) ?? null, setItem: (k, v) => mem.set(k, String(v)), removeItem: (k) => mem.delete(k) }
const put = (k, v) => mem.set(k, JSON.stringify(v))
const { savedGames, setSaved, endSaved, joinedGames, setJoined } = await import("../src/store/saved.js")
const { pastEvents } = await import("../src/engine/stats.js")

test("a game saved before players were kept apart belongs to the name in its seat", () => {
  mem.clear(); put("dp.solo", { t: { id: "a" }, me: 3 }); put("dp.t.a", { slots: { 3: { name: "Testing002" } }, logs: {} })
  assert.deepEqual(Object.keys(savedGames("solo")), ["testing002"]); assert.deepEqual(savedGames("practice"), {})
})
test("starting a game replaces only the same player's", () => {
  mem.clear(); for (const id of ["a", "b", "c"]) put("dp.t." + id, { slots: {}, logs: {} })
  setSaved("solo", "ann", { t: { id: "a" }, me: 0 }); setSaved("solo", "bo", { t: { id: "b" }, me: 0 })
  const all = setSaved("solo", "ann", { t: { id: "c" }, me: 0 })
  assert.deepEqual([all.ann.t.id, all.bo.t.id, mem.has("dp.t.a"), mem.has("dp.t.b")], ["c", "b", false, true])
  assert.deepEqual(Object.keys(endSaved("solo", "c")), ["bo"]); assert.ok(mem.has("dp.t.c"))
})
test("stand-alone games go to whoever played them", () => {
  mem.clear(); const g = (id) => ({ t: { id, startAt: 1 }, played: 6 })
  put("dp.games", { AAAAAA: g("AAAAAA"), BBBBBB: g("BBBBBB") }); put("dp.name", "Bo"); put("dp.stats", { x: { game: "AAAAAA", user: "ann" } })
  assert.deepEqual(joinedGames(), { ann: { AAAAAA: g("AAAAAA") }, bo: { BBBBBB: g("BBBBBB") } })
  const next = setJoined("ann", { id: "CCCCCC", startAt: 2 }, 12)
  assert.deepEqual([Object.keys(next.ann), Object.keys(next.bo)], [["CCCCCC", "AAAAAA"], ["BBBBBB"]]); assert.deepEqual(joinedGames(), next)
})
test("only finished tournaments count as past ones", () => {
  const r = { game: "g", title: "", at: 5, orbits: 4, pct: 2, place: 3, of: 18 }
  assert.deepEqual(pastEvents([r, { ...r, place: 0 }, { ...r, game: "h", title: "H", last: 9, main: "pts", imps: 4, pts: 6 }]),
    [{ id: "h", name: "H", date: 9, place: 3, of: 18, pct: .5, main: "pts", imps: 4, pts: 6 }, { id: "g", name: "Against bots", date: 5, place: 3, of: 18, pct: .5, main: "pct", imps: 0 }])
})
