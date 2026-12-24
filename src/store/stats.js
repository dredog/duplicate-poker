// Saves player stats. Each record is kept in this browser first and then sent to the shared store, so nothing
// is lost while the server can't be reached. Unsent records are tried again on the next save or visit.
import { box } from "./local.js"
import { sharedStore } from "./index.js"
import { isNewer, addStats, emptyStats, playerType } from "../engine/stats.js"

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
      try { await store.stats.put(rec, isNewer) } catch (e) { if (e.code === "permission-denied") continue; throw e }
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
  all[rec.id] = rec
  // Drop the oldest once there are too many, but never one that hasn't been sent.
  const old = Object.values(all).filter((r) => r.sent).sort((a, b) => a.at - b.at)
  while (Object.keys(all).length > KEEP && old.length) delete all[old.shift().id]
  box.set(KEY, all)
  sendStats()
}
// One player's records, newest first. `shared` is false when only this browser's could be read.
export async function loadStats(user) {
  const store = await sharedStore(), got = {}
  let shared = !!store.live
  if (shared) try { for (const r of await store.stats.of(user)) got[r.id] = r } catch { shared = false }
  for (const r of Object.values(mine())) if (r.user === user && isNewer(r, got[r.id])) got[r.id] = r
  return { shared, rows: Object.values(got).sort((a, b) => b.at - a.at) }
}
// Names of people who played lately, for the look-up list.
export async function recentPlayers() {
  const store = await sharedStore()
  const rows = [...Object.values(mine()), ...(store.live ? await store.stats.recent().catch(() => []) : [])].sort((a, b) => b.at - a.at)
  return [...new Map(rows.map((r) => [r.user, r.name])).entries()].slice(0, 12)
}
// Type tags for a list of players, as { user: key of TYPES }. Players without enough hands are left out.
// Looked up at most once every ten minutes for each name.
const known = {}
export async function playerTypes(users) {
  const out = {}
  await Promise.all([...new Set(users)].filter(Boolean).map(async (u) => {
    if (!known[u] || Date.now() - known[u].at > 600e3) known[u] = { at: Date.now(), type: loadStats(u).then((d) => playerType(d.rows.reduce(addStats, emptyStats())), () => null) }
    const k = await known[u].type; if (k) out[u] = k
  }))
  return out
}
