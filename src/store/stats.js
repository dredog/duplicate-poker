// Saves player stats. Each record is kept in this browser first and then sent to the shared store, so nothing
// is lost while the server can't be reached. Unsent records are tried again on the next save or visit.
import { box } from "./local.js"
import { sharedStore } from "./index.js"
import { isNewer, addStats, emptyStats, playerType, playedAt, keepDate, within, pastEvents, EVENT_MONTHS } from "../engine/stats.js"
import { FORMATS } from "../engine/tournament.js"
import { SCHEDULED } from "../schedule.js"

const KEY = "dp.stats", KEEP = 300
const mine = () => box.get(KEY, {})
let chain = Promise.resolve()

export function sendStats() {
  chain = chain.then(async () => {
    const store = await sharedStore()
    if (!store.live || store.readOnly) return
    for (const { sent, ...rec } of Object.values(mine())) {
      if (sent) continue
      // Refused: the username belongs to an account that isn't signed in here. Keep it for later and go on.
      try { await store.stats.put(rec, isNewer, keepDate) } catch (e) { if (e.code === "permission-denied") continue; throw e }
      const all = mine(), now = all[rec.id]
      // It may have moved on while it was being sent.
      if (now && now.at === rec.at) { now.sent = true; box.set(KEY, all) }
    }
  }).catch(() => { /* stays unsent */ })
  return chain
}
export function saveStats(rec) {
  const all = mine()
  if (!rec.user || !rec.hands || !isNewer(rec, all[rec.id])) return
  all[rec.id] = keepDate(rec, all[rec.id])
  // Drop the oldest once there are too many, but never one that hasn't been sent.
  const old = Object.values(all).filter((r) => r.sent).sort((a, b) => a.at - b.at)
  while (Object.keys(all).length > KEEP && old.length) delete all[old.shift().id]
  box.set(KEY, all)
  sendStats()
}
// Records saved before table sizes were kept have no `size`. Fill it in where the event only had one size.
const sized = Object.fromEntries(SCHEDULED.map((t) => [t.id, [...new Set((FORMATS[t.format]?.stages || []).map((s) => s.seats))]]).filter(([, n]) => n.length === 1).map(([id, n]) => [id, n[0]]))
const withSize = (r) => (r.size || !sized[r.game] ? r : { ...r, size: { [sized[r.game]]: r } })
// One player's records, newest first. `shared` is false when only this browser's could be read.
export async function loadStats(user) {
  const store = await sharedStore(), got = {}
  let shared = !!store.live
  if (shared) try { for (const r of await store.stats.of(user)) got[r.id] = r } catch { shared = false }
  for (const r of Object.values(mine())) if (r.user === user && isNewer(r, got[r.id])) got[r.id] = keepDate(r, got[r.id])
  return { shared, rows: Object.values(got).map(withSize).sort((a, b) => playedAt(b) - playedAt(a)) }
}
// A player's finished tournaments. An account's come from the server, so they are the same on every device. The last answer
// is kept here and read again only when the number of finished tournaments has changed. A name without an account only gets
// what was played in this browser, because anyone can type any name.
const PAST = "dp.past"
const join = (user, rows) => { const own = pastEvents(Object.values(mine()).filter((r) => r.user === user)), have = new Set(own.map((r) => r.id)); return [...own, ...rows.filter((r) => !have.has(r.id))].sort((a, b) => b.date - a.date) }
const kept = (user) => { const p = box.get(PAST); return p?.user === user ? p.rows : null }
export const pastHere = (user, account) => (user ? join(user, (account && kept(user)) || []) : [])
export async function loadPast(user) {
  const store = await sharedStore()
  if (store.live) try {
    const have = kept(user)
    if (!have || have.length !== await store.stats.finished(user)) box.set(PAST, { user, rows: pastEvents(await store.stats.of(user)) })
  } catch { /* show what was kept */ }
  return pastHere(user, true)
}
// Names of people who played lately, for the look-up list.
export async function recentPlayers() {
  const store = await sharedStore()
  const rows = [...Object.values(mine()), ...(store.live ? await store.stats.recent().catch(() => []) : [])].sort((a, b) => b.at - a.at)
  return [...new Map(rows.map((r) => [r.user, r.name])).entries()].slice(0, 12)
}
// Type tags for the people in an event, as { user: key of TYPES }, from their last month of play. Players without enough hands are left out.
// Looked up at most once every ten minutes for each name.
const known = {}
export async function playerTypes(users) {
  const out = {}
  await Promise.all([...new Set(users)].filter(Boolean).map(async (u) => {
    if (!known[u] || Date.now() - known[u].at > 600e3) known[u] = { at: Date.now(), type: loadStats(u).then((d) => playerType(within(d.rows, EVENT_MONTHS, Date.now()).reduce(addStats, emptyStats())), () => null) }
    const k = await known[u].type; if (k) out[u] = k
  }))
  return out
}
