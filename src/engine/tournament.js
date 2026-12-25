// A whole tournament worked out from its settings, who holds which seat, and the actions people took.
// Bots never need saving: their play is recomputed the same way everywhere.
import { MOVES } from "./movements.js"
import { rngFrom, shuffle } from "./cards.js"
import { createOrbit, startHand, act } from "./orbit.js"
import { decide } from "./bots.js"
import { drawTypes, BOT_NAMES, BOTS, PLANNED, STANDIN } from "./profiles.js"
import { readsFor, newRecord, record } from "./balanced.js"
import { lineup, seatPeople } from "./draw.js"
import { against, mergeRead, PRACTICE, practiceField, practicePlan } from "./exploit.js"
import { emptyStats, countHand } from "./stats.js"
import { emptyCoach, countSpots, readOf } from "./coach.js"
import { crossImps, sharedPlaces, byScore, mainScore, impsOf, winOf, withPoints, IMPS, WIN_BONUS, MISSED_IMPS } from "./imps.js"
export { BOTS, IMPS, WIN_BONUS }

// Chips. New events carry bb: 2 for blinds of 1 and 2, with 200 chips as a full 100 bb stack. Events without
// it were played with 5 and 10, and keep them so that their hands and results stay the same.
export const BB = 2, STACKS = [40, 60, 100].map((n) => n * BB), FULL = 100 * BB
export const bbOf = (t) => t.bb || 10
export const blinds = (t) => ({ sb: bbOf(t) / 2, bb: bbOf(t), ante: bbOf(t) })
// Players can't choose the ones marked event, which are for listed tournaments, or old. The old ones stay because tournaments were played with them.
export const FORMATS = {
  open: { name: "Standard", size: 18, stages: [{ tables: 3, seats: 6, orbits: 12 }] },
  sprint: { name: "Short", size: 18, stages: [{ tables: 3, seats: 6, orbits: 9 }] },
  cut12: { event: true, name: "Standard with a cut", size: 18, stages: [{ tables: 3, seats: 6, orbits: 6 }, { tables: 2, seats: 6, orbits: 6 }] },
  extended: { name: "Extended", size: 24, stages: [{ tables: 3, seats: 8, orbits: 7 }, { tables: 2, seats: 8, orbits: 7 }] },
  standard: { old: true, name: "66 boards", size: 18, stages: [{ tables: 3, seats: 6, orbits: 6 }, { tables: 2, seats: 5, orbits: 6 }] },
  short: { old: true, name: "44 boards", size: 18, stages: [{ tables: 3, seats: 6, orbits: 4 }, { tables: 2, seats: 5, orbits: 4 }] },
  long: { old: true, name: "88 boards", size: 18, stages: [{ tables: 3, seats: 6, orbits: 8 }, { tables: 2, seats: 5, orbits: 8 }] },
  three: { old: true, name: "Three-stage", size: 28, stages: [{ tables: 4, seats: 7, orbits: 5 }, { tables: 3, seats: 6, orbits: 5 }, { tables: 2, seats: 5, orbits: 6 }] },
}
export const CHOICES = Object.fromEntries(Object.entries(FORMATS).filter(([, f]) => !f.old && !f.event))
export const formatOf = (t) => (t.format === "practice" ? PRACTICE : FORMATS[t.format])
export const boardsIn = (f) => f.stages.reduce((a, s) => a + s.orbits * s.seats, 0)
// Where each cut falls: one entry for every stage after the first, with the number of players who go through.
export const cutsIn = (f) => f.stages.slice(1).map((s, i) => ({ stage: i, at: s.tables * s.seats }))
export const orbitsIn = (f) => f.stages.reduce((a, s) => a + s.orbits, 0)
// The most matchpoints each orbit can be worth, one entry per orbit: one for every other table.
export const maxMps = (f) => f.stages.flatMap((s) => Array(s.orbits).fill(s.tables - 1))

// Late entry: a newcomer takes over a bot's seat at the next orbit break. Change the two numbers to change the rule.
export const LATE = { lastOrbit: 2, missedPct: 0.4 }
// Late entry closes before the first cut, however short the stage is.
export const lateUntil = (F) => Math.min(LATE.lastOrbit, F.stages.length > 1 ? F.stages[0].orbits - 1 : Infinity)

// t: { id, seed, format, stack, bb, bots, imps, win }. `imps` is the IMP scale and whether IMPs decide places, and `win` what beating a player adds, see imps.js. `bots` is the bot version, see profiles.js.  Every seat starts as a bot; people take seats over.
export function botField(t) {
  const n = formatOf(t).size, r = rngFrom("field|" + t.seed), names = shuffle(BOT_NAMES.slice(), r)
  if (t.format === "practice") return practiceField(names)
  const types = drawTypes(n, r, t.bots || 1)
  return Array.from({ length: n }, (_, i) => ({ name: names[i % names.length], type: types[i] }))
}
const movesFor = (S) => MOVES[`${S.tables}x${S.seats}x${S.orbits}`]
const randomOrder = (t, stage, field) => shuffle(field.slice(), rngFrom(`seat|${t.seed}|${stage}`))
// Free seats, in the order to hand them out. With the planned draw each newcomer gets the seat that is compared most with the people already in.
export function openSeats(t, slots) {
  if (t.format === "practice") return slots[0] ? [] : [0]
  const n = FORMATS[t.format].size
  if (t.bots >= PLANNED) {
    const first = randomOrder(t, 0, Array.from({ length: n }, (_, i) => i))
    return lineup(movesFor(FORMATS[t.format].stages[0])).map((x) => first[x]).filter((i) => !slots[i])
  }
  return shuffle(Array.from({ length: n }, (_, i) => i), rngFrom("draw|" + t.seed)).filter((i) => !slots[i])
}
// `rev` sets a tournament's saved actions apart. Give a listed tournament a new one when its format changes, so that
// pages opened before the change can't add moves from the old format.
export const tableKey = (g, k, rev = "") => `${rev}o${g}t${k}`
export const actKey = (st) => `h${st.hand}_${st.k}`

// Bots' player types are shown unless whoever set the tournament up turned that off.
export const showsTypes = (t) => t.reveal !== false

export const isBot = (seat, auto) => !seat.human || !!auto[seat.id]
// Who plays for a person who has stepped away: a weaker bot (Balanced in version 1).
export const standinFor = (spec) => (spec.bots >= 2 ? STANDIN : "balanced")
export const botAct = (st, auto) => {
  const seat = st.spec.seats[st.toAct]
  if (!seat.human) return decide(st)
  const held = seat.type; seat.type = standinFor(st.spec); const a = decide(st); seat.type = held; return a
}
// Play an action nobody chose, and mark it so that player stats leave it out.
const actFor = (st, a) => { act(st, a); st.hist[st.hist.length - 1].auto = true }
// Values in the action log: an action, "t" (clock ran out: check or fold) or "A" (clock ran out again: autopilot).
export function applyLogged(st, v, auto, outs) {
  const id = st.spec.seats[st.toAct].id
  if (v === "A") { auto[id] = true; actFor(st, botAct(st, auto)); return }
  if (v === "t") { outs[id] = (outs[id] || 0) + 1; actFor(st, "f"); return }
  act(st, String(v))
}
// Play a table forward as far as the log allows.
export function runTable(spec, acts, startAuto) {
  const st = createOrbit(spec), auto = { ...startAuto }, outs = {}
  while (!st.done) {
    if (st.phase !== "play") { startHand(st); continue }
    const seat = spec.seats[st.toAct]
    if (isBot(seat, auto)) { actFor(st, botAct(st, auto)); continue }
    const v = acts[actKey(st)]
    if (v === undefined) return { st, auto, outs, done: false, waiting: { key: actKey(st), id: seat.id, name: seat.name } }
    applyLogged(st, v, auto, outs)
  }
  return { st, auto, outs, done: true }
}

export function scoreSeat(chips, bb, scale = IMPS, win = 0) { // one seat, one entry per table
  return chips.map((c, i) => {
    const others = chips.filter((_, j) => j !== i)
    const beat = others.filter((o) => c > o).length, tied = others.filter((o) => c === o).length
    return withPoints({ beat, tied, of: others.length, pct: (beat + tied / 2) / others.length, diff: (c - others.reduce((a, b) => a + b, 0) / others.length) / bb, imps: crossImps(c, others, bb, scale) }, win)
  })
}

// slots: { seatNumber: { name, pid, from, back } }   logs: { "o0t1": { h0_3: "c", ... } }
// cache: any object kept between calls.

// What a page has to follow, so that it doesn't pay a database read for every move at every table.
// `tables` are logs to follow move by move: my own table while it plays. When a table ends, one of its players' pages adds
// END to its log, and `ended` is the mark that finished tables of this orbit carry. A page that waits for the others follows
// that mark only, and gets each table whole when it ends.
// People leave, and somebody has to run their clock. Someone alone at a table is followed by a person at the next one. When
// waiting takes long, the first person waiting follows the tables still going, then the next. `again`: ask again after so many ms.
export const END = "end", WAIT = 30000
const orbitMark = (key) => key.replace(/t\d+$/, "")
const present = (x, auto) => x.spec.seats.filter((s) => s.human && !auto[s.id]).map((s) => s.id)
export function tablesToFollow(t, slots, logs, me, cache, now = Date.now()) {
  const none = { tables: [], ended: null, again: 0 }
  if (!Object.keys(slots).length) return none
  const res = compute(t, slots, logs, cache), cur = res.current, held = cache.held || []
  // Stay with a table that has ended until its log says so.
  const last = [res.orbits[res.orbits.length - 1], cur].filter(Boolean).flatMap((o) => o.tables).filter((x) => held.includes(x.key) && x.run.done && !logs[x.key]?.[END]).map((x) => x.key)
  const out = (tables, more) => ({ ...none, ...more, tables: (cache.held = [...new Set([...tables, ...last])]) })
  if (!cur) return out([])
  const tabs = cur.tables, going = tabs.filter((x) => !x.run.done).map((x) => x.key), mine = tabs.findIndex((x) => x.spec.seats.some((s) => s.human && s.id === me)), people = tabs.map((x) => present(x, cur.startAuto))
  if (mine >= 0 && !tabs[mine].run.done) {
    const helper = (k) => { for (let i = 1; i < tabs.length; i++) { const p = people[(k + i) % tabs.length]; if (p.length) return p[0] } }
    return out(tabs.filter((x, k) => k === mine || (!x.run.done && people[k].length === 1 && helper(k) === me)).map((x) => x.key))
  }
  // Someone without a seat has to see the first move, because that is when entering becomes late entry.
  if (mine < 0 && res.g === 0 && !Object.values(logs).some((l) => Object.keys(l).length)) return out(going)
  const ended = orbitMark(tabs[0].key); if (cache.wait?.ended !== ended) cache.wait = { ended, at: now }
  const line = tabs.flatMap((x, k) => (x.run.done ? people[k] : [])), at = line.indexOf(me), left = cache.wait.at + WAIT * (at < 0 ? line.length + 3 : at + 1) - now
  return left > 0 ? out([], { ended, again: left }) : out(going, { ended })
}
// Ended tables that this page should mark. Each page at the table waits a little longer than the one before it.
export function tablesToMark(res, logs, me, live) {
  return [res.orbits[res.orbits.length - 1], res.current].filter(Boolean).flatMap((o) => o.tables.filter((x) => live.includes(x.key) && x.run.done && !logs[x.key]?.[END]).map((x) => {
    const p = present(x, x.run.auto), i = p.indexOf(me); return { key: x.key, mark: orbitMark(x.key), after: 4000 * (i < 0 ? p.length + 1 : i) }
  }))
}

// Is a person's seat being played by a bot, and from which orbit do they play it again? null: they play it themselves.
// `back` is 0 until they say they are back. `can` is false in the last orbit, when there is nothing left to come back for.
export function awayState(t, res, slots, id) {
  const here = res.current?.tables.find((x) => x.spec.seats.some((s) => s.id === id))
  if (res.done || !slots[id] || !(res.auto[id] || here?.run.auto[id])) return null
  return { back: slots[id].back > res.g ? slots[id].back : 0, can: res.g + 1 < orbitsIn(formatOf(t)) }
}
export function compute(t, slots, logs, cache = {}, stopAt = Infinity) {
  const F = formatOf(t), bots = cache.bots || (cache.bots = botField(t))
  const main = mainScore(t), players = bots.map((b, id) => {
    const h = slots[id]
    return { id, name: h ? h.name : b.name, human: !!h, pid: h ? h.pid : null, from: h ? h.from || 0 : null, type: b.type, bot: b, pct: [], diff: 0, imps: 0, impOrbits: [], main, out: null }
  })
  const orbits = []; let field = players.map((p) => p.id).filter((id) => !F.fixed || id % 6 === 0), g = 0, auto = {}, autoAt = {}
  // In practice, what the opponents know grows after every orbit with what the player just did.
  const now = F.fixed ? [emptyStats(), emptyCoach()] : null
  // From version 6 the Balanced bots learn how people play, and how bots play whose types are hidden, from finished orbits.
  const learns = t.bots >= 6 && !F.fixed, shown = showsTypes(t), seen = {}
  for (let sI = 0; sI < F.stages.length; sI++) {
    const S = F.stages[sI], mv = movesFor(S)
    let seatOrder = randomOrder(t, sI, field)
    // openSeats() plans the first stage. After a cut, the people still in are placed again.
    if (sI && t.bots >= PLANNED) seatOrder = seatPeople(mv, seatOrder, (id) => players[id].human && players[id].from <= g)
    for (let o = 0; o < S.orbits; o++, g++) {
      const plan = F.fixed ? practicePlan(o) : mv[o].map((row) => row.map((x) => seatOrder[x])), base = { g, stage: sI, orbit: o, plan, S }
      // Back from being away: manual play resumes at the orbit named in the seat.
      for (const id in auto) { const b = slots[id] && slots[id].back; if (b != null && b > autoAt[id] && b <= g) delete auto[id] }
      if (g >= stopAt) return { done: false, preview: base, players, orbits, field, g, stage: sI, orbit: o, auto, standings: rank(players, field) }
      const tables = [], runs = [], read = now && readOf(...mergeRead(t.known, ...now))
      for (let k = 0; k < S.tables; k++) {
        const seats = plan.map((row) => { const p = players[row[k]], human = p.human && p.from <= g; return { id: p.id, name: human ? p.name : p.bot.name, type: p.type, human } })
        const spec = { key: `${t.seed}|${g}`, seats, stack: t.stack || 1000, ...blinds(t), hands: S.seats, bots: t.bots || 1 }
        if (learns) spec.reads = readsFor(seats, { shown, auto, seen })
        if (read) spec.foe = { id: k * S.seats, read, against }
        const acts = logs[tableKey(g, k, t.rev)] || {}
        const sig = seats.map((s) => s.id + (s.human ? (auto[s.id] ? "a" : "h") : "b")).join() + (seats.some((s) => s.human && !auto[s.id]) ? JSON.stringify(acts) : "") + (learns ? JSON.stringify(seats.map((s) => (s.human || !shown ? spec.reads[s.id] : 0))) : "")
        const ck = tableKey(g, k); let hit = cache[ck]
        if (!hit || hit.sig !== sig) hit = cache[ck] = { sig, run: runTable(spec, acts, auto), spec }
        tables.push(hit); runs.push(hit.run)
      }
      const cur = { ...base, tables: tables.map((x, k) => ({ key: tableKey(g, k, t.rev), spec: x.spec, run: x.run })), startAuto: { ...auto }, read }
      if (!runs.every((r) => r.done)) return { done: false, current: cur, players, orbits, field, g, stage: sI, orbit: o, auto, standings: rank(players, field) }
      if (learns) for (const { spec, run } of tables) spec.seats.forEach((p, s) => { if (p.human || !shown) for (const h of run.st.results) record((seen[p.id] = seen[p.id] || newRecord()), h, s, spec) })
      // Score each seat across the tables.
      cur.score = {}
      plan.forEach((row, s) => {
        const chips = runs.map((r) => r.st.chips[s]), sc = scoreSeat(chips, bbOf(t), impsOf(t), winOf(t))
        row.forEach((id, k) => {
          const p = players[id], missed = p.human && p.from > g
          let x = { ...sc[k], seat: s, table: k, chips: chips[k], missed }
          if (missed) { x.pct = LATE.missedPct; x.diff = 0; x.imps = MISSED_IMPS; x = withPoints(x, winOf(t)) }
          cur.score[id] = x; p.pct.push(x.pct); p.diff += x.diff; p.imps += x.imps; p.impOrbits.push(x.imps)
          if (x.pts != null) { p.pts = (p.pts || 0) + x.pts; p.par = (p.par || 0) + x.par; p.ptOrbits = [...(p.ptOrbits || []), x.pts] }
        })
      })
      if (now) {
        const s = plan.findIndex((row) => row[0] === 0)
        for (const h of runs[0].st.results) if (h.start[s] > 0) { countHand(h, s, now[0]); if (h.hist.some((x) => x.s === s)) countSpots(now[1], h, s, t.bots || 1, bbOf(t)) }
      }
      const next = {}
      runs.forEach((r) => { for (const id in r.auto) { next[id] = true; if (!(id in auto)) autoAt[id] = g } })
      auto = next
      cur.standings = rank(players, field)
      orbits.push(cur)
    }
    const order = rank(players, field), keep = sI + 1 < F.stages.length ? F.stages[sI + 1].tables * F.stages[sI + 1].seats : 0
    // Places by each score compare only players who stopped at the same stage, because they played the same number of orbits.
    const gone = order.slice(keep), byImps = sharedPlaces(gone.map((r) => r.imps)), byPct = sharedPlaces(gone.map((r) => r.pct))
    gone.forEach((r, i) => { players[r.id].out = { stage: sI, place: keep + i + 1, impPlace: keep + byImps[i], pctPlace: keep + byPct[i] } })
    field = order.slice(0, keep).map((r) => r.id)
  }
  const final = players.filter((p) => p.out).sort((a, b) => a.out.place - b.out.place).map((p) => row(p, p.out.place))
  return { done: true, players, orbits, g, standings: final, stage: F.stages.length - 1, auto, read: now && readOf(...mergeRead(t.known, ...now)), session: now }
}
const avg = (a) => (a.length ? a.reduce((x, y) => x + y, 0) / a.length : 0)
const row = (p, place) => ({ id: p.id, name: p.name, human: p.human, pid: p.pid, type: p.type, pct: avg(p.pct), diff: p.diff, imps: p.imps, pts: p.pts, par: p.par, impPlace: p.out ? p.out.impPlace : 0, pctPlace: p.out ? p.out.pctPlace : 0, main: p.main, n: p.pct.length, last: p.pct[p.pct.length - 1], place, out: p.out })
// The whole field, also while a later stage is played: those still in, then everyone who missed a cut.
export const wholeField = (r) => (r.done ? r.standings : [...r.standings, ...r.players.filter((p) => p.out).sort((a, b) => a.out.place - b.out.place).map((p) => row(p, p.out.place))])
// The whole field as it stood after the first `n` orbits: everyone ranked then, and below them anyone cut before that.
export function fieldAfter(r, n) {
  const rows = r.orbits[n - 1].standings, ranked = new Set(rows.map((x) => x.id))
  return [...rows, ...r.players.filter((p) => p.out && !ranked.has(p.id)).sort((a, b) => a.out.place - b.out.place).map((p) => row(p, p.out.place))]
}
// Best first by the event's main score, see byScore. Each score also gets its own places, where equal scores share one.
export function rank(players, field) {
  const rs = field.map((id) => row(players[id], 0)); rs.sort((a, b) => byScore(a.main)(a, b) || a.id - b.id)
  const byImps = sharedPlaces(rs.map((r) => r.imps)), byPct = sharedPlaces(rs.map((r) => r.pct))
  rs.forEach((r, i) => { r.place = i + 1; r.impPlace = byImps[i]; r.pctPlace = byPct[i] }); return rs
}
