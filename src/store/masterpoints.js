// Official tournaments that have ended but aren't in src/awards.data.js yet, worked out from their saved actions.
import { SCHEDULED } from "../schedule.js"
import { AWARDS } from "../awards.data.js"
import { compute } from "../engine/tournament.js"
import { eventAwards } from "../engine/masterpoints.js"
import { once } from "./index.js"

const known = {}
export async function waitingAwards(store) {
  if (!store?.auth) return []
  const due = SCHEDULED.filter((t) => t.startAt < Date.now() && !AWARDS.some((e) => e.id === t.id)), out = []
  for (const s of due) {
    if (!known[s.id]) {
      const t = { ...s, official: true }, { slots, logs } = await once(store, t.id)
      if (!Object.keys(slots).length) continue
      const res = compute(t, slots, logs); if (!res.done) continue
      known[s.id] = { id: t.id, name: t.name, at: t.startAt, of: res.standings.length, ...eventAwards(t, slots, res) }
    }
    out.push(known[s.id])
  }
  return out
}
