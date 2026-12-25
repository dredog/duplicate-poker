// What this browser remembers for each player, kept apart by username, so that people who share a browser never see each other's.
import { box, localStore } from "./local.js"
import { userKey } from "../engine/stats.js"

// Unfinished games against bots ("solo" and "practice"), as { user: { t, me } }.
const KEYS = { solo: ["dp.solos", "dp.solo"], practice: ["dp.practices", "dp.practice"] }
export function savedGames(kind) {
  const [key, old] = KEYS[kind], all = box.get(key); if (all) return all
  // Before 2026-12-25 a browser kept one, whoever was playing. Its seat says whose it is.
  const one = box.get(old), name = one && localStore.read(one.t.id).slots[one.me]?.name
  return name ? { [userKey(name)]: one } : {}
}
export function setSaved(kind, user, game) {
  const all = { ...savedGames(kind) }
  if (all[user] && all[user].t.id !== game?.t.id) localStore.drop(all[user].t.id)
  if (game) all[user] = game; else delete all[user]
  box.set(KEYS[kind][0], all); return all
}
// A finished game is no longer offered, but stays readable while its last page is open.
export function endSaved(kind, id) {
  const all = Object.fromEntries(Object.entries(savedGames(kind)).filter(([, g]) => g.t.id !== id))
  box.set(KEYS[kind][0], all); return all
}

// Stand-alone games a player has opened, as { user: { game id: { t, played } } }.
export function joinedGames() {
  const all = box.get("dp.joined"); if (all) return all
  // The old list didn't say whose it was. The stats do, once an orbit was finished. The rest go to the name typed here.
  const out = {}, recs = Object.values(box.get("dp.stats", {})), here = userKey(box.get("dp.name", ""))
  for (const [id, g] of Object.entries(box.get("dp.games", {}))) {
    const users = new Set(recs.filter((r) => r.game === id).map((r) => r.user)); if (!users.size) users.add(here)
    for (const u of users) (out[u] = out[u] || {})[id] = g
  }
  return out
}
export function setJoined(user, t, played) {
  const all = joinedGames(), mine = Object.entries({ ...all[user], [t.id]: { t, played } }).sort((a, b) => b[1].t.startAt - a[1].t.startAt).slice(0, 40)
  const next = { ...all, [user]: Object.fromEntries(mine) }; box.set("dp.joined", next); return next
}
