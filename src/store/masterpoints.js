// Official tournaments that have ended but aren't in src/awards.data.js yet, with what they would add to the ratings, worked out from their saved actions.
import { official } from "../schedule.js"
import { AWARDS } from "../awards.data.js"
import { compute } from "../engine/tournament.js"
import { eventAwards } from "../engine/masterpoints.js"
import { ratedEvent } from "../engine/ratings.js"
import { once } from "./index.js"

const known = {}
export async function waitingAwards(store) {
  if (!store?.auth) return []
  // Daily ones that nobody played are never recorded, so look back only a week.
  const due = official(Date.now(), 7).filter((t) => t.startAt < Date.now() && !AWARDS.some((e) => e.id === t.id)), out = []
  for (const s of due) {
    if (!known[s.id]) {
      const t = { ...s, official: true }, { slots, logs } = await once(store, t.id)
      if (!Object.keys(slots).length) continue
      const res = compute(t, slots, logs); if (!res.done) continue
      known[s.id] = { id: t.id, name: t.name, at: t.startAt, of: res.standings.length, ...eventAwards(t, slots, res), rated: ratedEvent(t, slots, res) }
    }
    out.push(known[s.id])
  }
  return out
}
