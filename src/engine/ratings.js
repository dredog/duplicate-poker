// Player ratings, Elo-style. A rating says how often a player finishes ahead of others, whoever they met: 100 points more
// means finishing ahead 64% of the time in a standard tournament, and 200 points more 76%.
// Only finishing places count, so a change to the scoring doesn't move the scale. Bots count as opponents with a fixed
// rating (bot-ratings.data.js), which is what gives a lone person among bots a meaningful rating.
// The method is Glicko's, with one change. Glicko would treat finishing ahead of 12 of 17 players as 17 separate games, but
// it is one performance seen 17 times: one good night beats most of the field. `weight` counts it as what it is worth.
import { userKey } from "./stats.js"
import { playedEnough } from "./masterpoints.js"
import { BOT_RATINGS } from "./bot-ratings.data.js"
import { LINKED } from "../rating-links.data.js"

export const RATING = {
  start: 1500,      // a new player, level with the Balanced bot of version 5
  spread: 200,      // how unsure we are of a new player: two in three are taken to be within this many points of `start`
  perDay: 23,       // what a day adds to the square of that, because people change. 40 grows to about 100 in a year away
  standard: 12,     // the orbits in a standard tournament. A longer one shows more, a shorter one less
  settled: 90,      // a range wider than this either way is shown as provisional
}
const Q = Math.log(10) / 400, SURE = 1.96
// How often someone this many points better finishes ahead.
export const chance = (points) => 1 / (1 + Math.exp(-Q * points))
// Against m others, one performance is worth at most three separate games. For evenly matched players the share of the field
// you finish ahead of varies as 1/12 x (1 + 2/m), and separate games as 1/4m. Simulated tournaments agree.
export const weight = (m) => (3 * m) / (m + 2)
// Bot versions without ratings of their own use the latest one before them.
export function botRating(type, version = 1) {
  const known = Object.keys(BOT_RATINGS).map(Number).sort((a, b) => a - b), v = known.findLast((x) => x <= version) ?? known[0]
  return BOT_RATINGS[v][type] ?? BOT_RATINGS[v].balanced
}

// Someone without an account is told apart by their name and the browser they play in, so typing another player's name
// doesn't reach that player's rating. The key can't be mistaken for a username, which has no colon in it.
export function guestKey(pid, name) {
  let a = 0xdeadbeef, b = 0x41c6ce57 // cyrb53, a short hash. It isn't secret: seats can be read by anyone.
  for (const ch of `${pid}|${userKey(name)}`) { const c = ch.codePointAt(0); a = Math.imul(a ^ c, 2654435761); b = Math.imul(b ^ c, 1597334677) }
  a = Math.imul(a ^ (a >>> 16), 2246822507) ^ Math.imul(b ^ (b >>> 13), 3266489909); b = Math.imul(b ^ (b >>> 16), 2246822507) ^ Math.imul(a ^ (a >>> 13), 3266489909)
  return "guest:" + (4294967296 * (2097151 & b) + (a >>> 0)).toString(36)
}
export const isGuest = (user) => user.startsWith("guest:")

// What an official tournament adds to src/ratings.data.js: who finished where. Those a bot mostly played for are
// left out. Someone with several seats counts with the one they took first.
export function ratedEvent(t, slots, res) {
  if (!res?.done || !t.official) return null
  const rows = [], first = new Map()
  for (const [id, s] of Object.entries(slots)) { const who = s.uid || s.pid; if (!first.has(who) || (s.at || 0) < first.get(who).at) first.set(who, { id: +id, at: s.at || 0 }) }
  for (const r of res.standings) {
    if (!r.human) rows.push({ bot: r.type, place: r.place, n: r.n })
    const s = slots[r.id]
    if (r.human && s && first.get(s.uid || s.pid).id === r.id && playedEnough(res, r.id)) rows.push({ user: s.uid ? userKey(r.name) : guestKey(s.pid, r.name), name: r.name, place: r.place, n: r.n })
  }
  return { id: t.id, name: t.name, at: t.startAt, bots: t.bots || 1, of: res.standings.length, rows }
}

// One player's new rating after one event. me and opp: { r, dev }; opp also has `won` (1 ahead, 0 behind, .5 level) and k,
// how much the length of the event stretches the gap between two players.
export function rate(me, opps) {
  if (!opps.length) return { ...me, expected: null, actual: null }
  let u = 0, v = 0, expected = 0, actual = 0
  for (const o of opps) {
    const g = o.k / Math.sqrt(1 + 3 * (Q * o.k * o.dev / Math.PI) ** 2), e = chance(g * (me.r - o.r))
    u += g * (o.won - e); v += g * g * e * (1 - e); expected += e; actual += o.won
  }
  const w = weight(opps.length) / opps.length, sure = 1 / me.dev ** 2 + Q * Q * v * w
  return { r: me.r + Q * u * w / sure, dev: Math.sqrt(1 / sure), expected, actual }
}

// Everyone's rating from the recorded events, best first. They are worked out from the start each time, so any number
// above can be changed later. now: when the range is asked for, since it widens while a player is away.
// links: guests who have an account now, as { guest key: username }.
export function ratings(events, now, links = LINKED) {
  const by = new Map(), drift = (p, at) => Math.min(RATING.spread, Math.sqrt(p.dev ** 2 + RATING.perDay * Math.max(0, at - p.at) / 864e5))
  for (const e of [...new Map(events.map((x) => [x.id, x])).values()].sort((a, b) => a.at - b.at)) {
    const field = e.rows.map((x) => {
      if (x.bot) return { ...x, r: botRating(x.bot, e.bots), dev: 0 }
      x = { ...x, user: links[x.user] || x.user }
      const p = by.get(x.user); return { ...x, r: p?.r ?? RATING.start, dev: p ? drift(p, e.at) : RATING.spread }
    })
    // The length of an event is its average number of orbits per player, the same for every pair. If players who missed a cut
    // counted as shorter meetings, beating them would count for less than losing to the others, and finalists would drift down.
    const k = Math.sqrt(field.reduce((a, x) => a + x.n, 0) / field.length / RATING.standard)
    // Everyone is rated against what the others were rated before the event.
    for (const me of field.filter((x) => x.user)) {
      const opps = field.filter((x) => x !== me).map((x) => ({ r: x.r, dev: x.dev, won: x.place > me.place ? 1 : x.place < me.place ? 0 : .5, k }))
      const next = rate(me, opps), old = by.get(me.user)
      by.set(me.user, { user: me.user, name: me.name, guest: isGuest(me.user), r: next.r, dev: next.dev, at: e.at, log: [...(old?.log || []), { id: e.id, name: e.name, at: e.at, place: me.place, of: e.of, met: opps.length, expected: next.expected, actual: next.actual, from: me.r, to: next.r }] })
    }
  }
  return [...by.values()].map((p) => { const dev = drift(p, now ?? p.at), range = SURE * dev; return { ...p, dev, range, provisional: range > RATING.settled } }).sort((a, b) => b.r - a.r || (a.user < b.user ? -1 : 1))
}
