// Masterpoints: first place earns one for every person who played, each place below it earns a share of the one above,
// and the top 40% of the field are paid.
// Official tournaments award them, to players with an account. The numbers here can be changed freely: awards
// already made are kept in src/awards.data.js and don't move.
import { userKey } from "./stats.js"

export const MP = {
  perPlayer: 1,   // for first place, for each person in the event; bots add nothing
  step: .7,       // what each place down to `steep` earns, as a share of the place above
  steep: 4,
  later: .85,     // the same for the places after that, so that the last paid places stay worth reaching
  depth: .4,      // the share of the field, bots included, that is paid
  own: .5,        // the share of your orbits you must play yourself, not the stand-in
}
export const LEVELS = { club: 1, special: 2 }
const cents = (x) => Math.round(x * 100 + 1e-9) / 100

// The masterpoints for each paid place, first place first. size: seats, bots included. people: how many weren't bots.
export function scale(size, people, level = "club") {
  let x = people * MP.perPlayer * (LEVELS[level] || 1)
  return Array.from({ length: Math.floor(size * MP.depth) }, (_, i) => cents(i ? (x *= i < MP.steep ? MP.step : MP.later) : x))
}
export const playedEnough = (res, id) => {
  const mine = res.orbits.filter((o) => o.score[id]), own = mine.filter((o) => !o.score[id].missed && !o.startAuto[id])
  return own.length >= mine.length * MP.own
}
// Who earned what in a finished tournament. Bots keep their places but earn nothing, so nobody moves up past one.
// Someone without an account earns nothing but does add to the event. A person counts once, at their best place,
// however many seats they took, and someone the stand-in mostly played for doesn't count.
export function eventAwards(t, slots, res) {
  const seen = new Set(), rows = []
  if (!res?.done || !t.official) return { people: 0, rows }
  for (const r of res.standings) {
    const s = slots[r.id]
    if (!s || seen.has(s.pid) || !playedEnough(res, r.id)) continue
    seen.add(s.pid); if (s.uid) rows.push({ id: r.id, uid: s.uid, user: userKey(r.name), name: r.name, place: r.place })
  }
  const pay = scale(res.standings.length, seen.size, t.level)
  return { people: seen.size, rows: rows.filter((r) => r.place <= pay.length).map((r) => ({ ...r, mp: pay[r.place - 1] })) }
}

// The American Contract Bridge League's ranks and the totals they need.
export const RANKS = [[0, "Rookie"], [5, "Junior Master"], [20, "Club Master"], [50, "Sectional Master"], [100, "Regional Master"], [200, "National Master"], [500, "Life Master"]]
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
