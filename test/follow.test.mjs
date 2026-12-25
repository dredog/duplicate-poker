// Pages that follow only their own table: does everyone still get every result, and how many database reads does it take?
import test from "node:test"
import assert from "node:assert/strict"
import { compute, openSeats, tablesToFollow, tablesToMark, END } from "../src/engine/tournament.js"

// Plays a whole event with a page for each person. Each page knows only what it follows. gone(name, g): their page is closed.
export function playEvent(n, { format = "short", gone = () => false, late = null } = {}) {
  const t = { id: "f", seed: "follow" + n, format, stack: 200, bb: 2, bots: 4, imps: 2, rev: "x", live: true }, slots = {}, server = {}, pages = []
  const join = (name, from) => { const i = openSeats(t, slots)[0]; slots[i] = { name, pid: name, from }; pages.push({ me: +i, name, logs: structuredClone(server), cache: {}, seen: {}, open: {}, marks: {}, idle: {}, reads: Object.keys(server).length }) }
  for (let i = 0; i < n; i++) join("P" + i, 0)
  let now = 0, moves = 0, all = 0
  const write = (key, k, v) => { const l = (server[key] ||= {}); if (k in l) return; l[k] = v; if (k !== END) { moves++; all += pages.length + 1 } }
  for (let step = 0; ; step++) {
    assert.ok(step < 60000, "the event is stuck"); now += 1000
    if (late && step === 20) join(late, 1)
    let over = true
    for (const p of pages) {
      const copy = (key, id) => { const v = JSON.stringify(server[key] || {}); if (p.open[id] !== v) { p.open[id] = v; p.logs[key] = JSON.parse(v); p.reads++ } }
      let r = compute(t, slots, p.logs, p.cache); if (gone(p.name, r.g)) continue
      const w = tablesToFollow(t, slots, p.logs, p.me, p.seen, now)
      for (const id in p.open) if (!w.tables.includes(id) && !id.startsWith("ended" + w.ended)) delete p.open[id]
      w.tables.forEach((k) => copy(k, k)); if (w.ended) for (const k in server) if (server[k][END] === w.ended) copy(k, "ended" + w.ended + k)
      r = compute(t, slots, p.logs, p.cache)
      for (const m of tablesToMark(r, p.logs, p.me, w.tables)) { p.marks[m.key] ??= now; if (now - p.marks[m.key] >= m.after) write(m.key, END, m.mark) }
      if (!r.done) { over = false; for (const x of r.current.tables) { const q = x.run.waiting; if (!q || !w.tables.includes(x.key)) continue
        const id = x.key + q.key; p.idle[id] ??= now
        if (q.id === p.me ? (now / 1000 + p.me) % 4 < 1 : now - p.idle[id] > 75000) write(x.key, q.key, q.id === p.me ? (moves % 5 ? "c" : "f") : x.run.outs[q.id] ? "A" : "t") } }
    }
    if (over) break
  }
  const truth = compute(t, slots, server), here = pages.filter((p) => !gone(p.name, truth.g))
  assert.ok(truth.done); for (const p of here) assert.deepEqual(compute(t, slots, p.logs).standings, truth.standings)
  return { moves, secs: now / 1000, reads: pages.reduce((a, p) => a + p.reads, 0), before: all }
}
test("everyone gets the same result while following only their own table", () => { for (const n of [1, 2, 5, 9]) { const r = playEvent(n); if (n > 4) assert.ok(r.reads < r.before / 2, `${n}: ${r.reads} of ${r.before}`) } })
test("the event goes on when people leave, at any table", () => { playEvent(3, { gone: (p, g) => p === "P1" && g > 0 }); playEvent(5, { gone: (p, g) => p !== "P0" && g > 1 }) })
test("a late entrant catches up", () => { playEvent(1, { late: "Late" }); playEvent(4, { late: "Late" }) })
