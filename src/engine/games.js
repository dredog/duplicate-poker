// Stand-alone games. Each player sits alone with the same five bots, holds the same cards in the same seat,
// and plays whenever they like. Players are compared orbit by orbit with everyone else who has played it.
// Every action is saved, the bots' included, so a later change to the bots can't alter hands already played.
import { rngFrom, shuffle } from "./cards.js"
import { createOrbit, startHand, act } from "./orbit.js"
import { drawTypes, BOT_NAMES, BOTS } from "./profiles.js"
import { readsFor } from "./balanced.js"
import { countHand, emptyStats, userKey } from "./stats.js"
import { countBoard, emptyCoach } from "./coach.js"
import { sharedPlaces, byScore, mainScore, impsOf, winOf, IMPS, WIN_BONUS } from "./imps.js"
import { scoreSeat, blinds, bbOf, BB } from "./tournament.js"

export const GAME = "game", GAME_SEATS = 6, MIN_DEALS = 6, MAX_DEALS = 120
const CODE_CH = "ABCDEFGHJKMNPQRSTUVWXYZ23456789"
export const isCode = (s) => new RegExp(`^[${CODE_CH}]{6}$`).test(s)
export const newCode = () => Array.from({ length: 6 }, () => CODE_CH[Math.floor(Math.random() * CODE_CH.length)]).join("")
export const isGame = (t) => !!t && t.format === GAME && Array.isArray(t.opponents) && t.deals > 0

// The bots and their version are stored with the game so that everyone meets the same ones, whatever changes later.
export function makeGame({ seed, ...rest }) {
  const r = rngFrom("game|" + seed), names = shuffle(BOT_NAMES.slice(), r), types = drawTypes(GAME_SEATS - 1, r, BOTS)
  return { ...rest, seed, format: GAME, bots: BOTS, bb: BB, imps: IMPS, win: WIN_BONUS, opponents: types.map((type, i) => ({ name: names[i], type })) }
}
export const orbitCount = (t) => Math.ceil(t.deals / GAME_SEATS)
// The last orbit is shorter when the deals don't divide evenly.
export const dealsInOrbit = (t, o) => Math.min(GAME_SEATS, t.deals - o * GAME_SEATS)

// Seats are redrawn every orbit, the same way at every player's table.
export function gameSpec(t, o) {
  const all = [{ id: "me", name: "You", type: "balanced", human: true }, ...t.opponents.map((b, i) => ({ id: i, name: b.name, type: b.type, human: false }))]
  // Everyone in a game meets the same bots, so these never learn from the person playing.
  const reads = t.bots >= 6 ? { reads: readsFor(all, { shown: t.reveal !== false }) } : {}
  return { key: `${t.seed}|${o}`, seats: shuffle(all, rngFrom(`seat|${t.seed}|${o}`)), stack: t.stack, ...blinds(t), hands: dealsInOrbit(t, o), bots: t.bots, ...reads }
}
export const mySeatIn = (st) => st.spec.seats.findIndex((s) => s.human)

const settle = (st) => { while (!st.done && st.phase !== "play") startHand(st) }
// log: every action so far, each followed by a comma, such as "f,c,r22,".
export function replay(t, o, log) {
  const st = createOrbit(gameSpec(t, o))
  for (const a of (log || "").split(",")) { if (!a) continue; settle(st); if (st.done) break; act(st, a) }
  settle(st)
  return st
}
// What to do with a new version of a log: "write" it, "keep" what is stored, or "clash" if another page played on differently.
export const mergeLog = (stored = "", next = "") => (stored.startsWith(next) ? "keep" : next.startsWith(stored) ? "write" : "clash")

// slots: { key: { name, pid, at } }   logs: { key: { o0: "...", o1: "..." } }   cache: any object kept between calls.
export function scoreGame(t, slots, logs, cache = {}) {
  const N = orbitCount(t), main = mainScore(t)
  const players = Object.entries(slots).map(([key, s]) => {
    const runs = [], mine = logs[key] || {}
    for (let o = 0; o < N && mine["o" + o]; o++) {
      const ck = key + "|" + o, log = mine["o" + o]
      if (cache[ck]?.log !== log) cache[ck] = { log, st: replay(t, o, log) }
      runs.push(cache[ck].st); if (!cache[ck].st.done) break
    }
    const ended = runs.filter((st) => st.done).length
    return { key, name: s.name, pid: s.pid, at: s.at || 0, runs, ended, played: runs.reduce((a, st) => a + (st.done ? st.spec.hands : st.results.length), 0), done: ended === N, scores: Array(N).fill(null), pct: null, diff: 0, imps: 0, main }
  })
  for (let o = 0; o < N; o++) {
    const who = players.filter((p) => p.ended > o); if (who.length < 2) continue
    scoreSeat(who.map((p) => p.runs[o].chips[mySeatIn(p.runs[o])]), bbOf(t), impsOf(t), winOf(t)).forEach((s, i) => { who[i].scores[o] = s })
  }
  // For matchpoints an orbit counts in proportion to its deals, so a short last orbit counts for less. IMPs add up.
  for (const p of players) {
    let sum = 0, w = 0
    p.scores.forEach((s, o) => { if (s) { const d = dealsInOrbit(t, o); sum += s.pct * d; w += d; p.diff += s.diff; p.imps += s.imps; if (s.pts != null) { p.pts = (p.pts || 0) + s.pts; p.par = (p.par || 0) + s.par } } })
    if (w) p.pct = sum / w
  }
  const finished = players.filter((p) => p.done).sort((a, b) => byScore(main)(a, b) || a.at - b.at)
  const byImps = sharedPlaces(finished.map((p) => p.imps)), byPct = sharedPlaces(finished.map((p) => p.pct ?? 0))
  finished.forEach((p, i) => { p.place = i + 1; p.impPlace = byImps[i]; p.pctPlace = byPct[i] })
  const playing = players.filter((p) => !p.done).sort((a, b) => b.played - a.played || a.at - b.at)
  return { orbits: N, players: [...finished, ...playing], finished: finished.length }
}

// The saved stats for one player's hands so far, in the form statRecord() uses for tournaments. There is no place,
// because it can move for as long as people keep playing, and a record with a place is never replaced.
export function gameStats(t, p, now, players = []) {
  const c = emptyStats(), ended = p.runs.filter((st) => st.done), scored = p.scores.filter(Boolean)
  for (const st of ended) for (const h of st.results) countHand(h, mySeatIn(st), c)
  return { id: `${t.id}_${p.key}`, user: userKey(p.name), name: p.name, game: t.id, title: t.name || "", live: false, done: p.done, at: now, orbits: scored.length, pct: scored.reduce((a, s) => a + s.pct, 0), place: 0, of: 0, ...c, coach: gameCoach(t, p, players) }
}
// How each board went against everyone else who has finished the same orbit. Seats are the same at every table.
export function gameCoach(t, p, players) {
  const c = emptyCoach()
  p.runs.forEach((st, o) => {
    if (!st.done) return
    const others = players.filter((q) => q.key !== p.key && q.ended > o)
    st.results.forEach((h, b) => countBoard(c, h, mySeatIn(st), others.map((q) => q.runs[o].results[b]), { o: o + 1, b: b + 1 }, t.bots || 1, bbOf(t)))
  })
  return c
}
