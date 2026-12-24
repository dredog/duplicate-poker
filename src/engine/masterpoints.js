// Masterpoints, after the American Contract Bridge League's rules for club games: first place earns a set amount for
// every table in play, places below it earn a falling share, and the top 40% of the field are paid.
// Official tournaments award them, to players with an account. The numbers here can be changed freely: awards
// already made are kept in src/awards.data.js and don't move.
import { userKey } from "./stats.js"

export const MP = {
  perTable: .2,   // for first place, for each four players (a bridge table), where everyone is ranked in one field
  bot: .25,       // how much of a player a bot, or someone without an account, counts for when sizing the field
  max: 2.5,       // the most first place can earn before the level is applied
  depth: .4,      // the share of the field that is paid
  own: .5,        // the share of your orbits you must play yourself, not the stand-in
}
export const LEVELS = { club: 1, special: 2 }
const SHARE = [1, .7, .5, .35, .2]
const cents = (x) => Math.round(x * 100 + 1e-9) / 100

// The masterpoints for each paid place, first place first.
export function scale(size, accounts, level = "club") {
  const players = accounts + (size - accounts) * MP.bot
  const first = cents(Math.min(MP.max, MP.perTable * players / 4) * (LEVELS[level] || 1))
  return Array.from({ length: Math.floor(size * MP.depth) }, (_, i) => cents(first * (SHARE[i] || 1 / (i + 1))))
}
const playedEnough = (res, id) => {
  const mine = res.orbits.filter((o) => o.score[id]), own = mine.filter((o) => !o.score[id].missed && !o.startAuto[id])
  return own.length >= mine.length * MP.own
}
// Who earned what in a finished tournament. Bots keep their places but earn nothing, so nobody moves up past one.
// An account counts once, at its best place, however many seats it took.
export function eventAwards(t, slots, res) {
  const accounts = new Set(), rows = []
  if (!res?.done || !t.official) return { accounts: 0, rows }
  for (const r of res.standings) {
    const uid = slots[r.id]?.uid
    if (!uid || accounts.has(uid) || !playedEnough(res, r.id)) continue
    accounts.add(uid); rows.push({ id: r.id, uid, user: userKey(r.name), name: r.name, place: r.place })
  }
  const pay = scale(res.standings.length, accounts.size, t.level)
  return { accounts: accounts.size, rows: rows.filter((r) => r.place <= pay.length).map((r) => ({ ...r, mp: pay[r.place - 1] })) }
}

// The bridge league's first ranks, at a fifth of its totals, because there are far fewer games to play here.
export const RANKS = [[0, "Rookie"], [1, "Junior Master"], [4, "Club Master"], [10, "Sectional Master"], [20, "Regional Master"], [40, "National Master"], [100, "Life Master"]]
export const rankOf = (mp) => RANKS.findLast(([n]) => mp >= n)[1]
// Totals from the recorded awards, most first. events: the list in src/awards.data.js.
export function totals(events) {
  const by = new Map()
  for (const e of new Map(events.map((x) => [x.id, x])).values()) for (const r of e.rows) {
    const p = by.get(r.user) || { user: r.user, name: r.name, mp: 0, events: 0, wins: 0 }
    by.set(r.user, { ...p, mp: cents(p.mp + r.mp), events: p.events + 1, wins: p.wins + (r.place === 1) })
  }
  return [...by.values()].sort((a, b) => b.mp - a.mp || b.wins - a.wins || (a.user < b.user ? -1 : 1))
}
