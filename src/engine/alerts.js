// Which players this page should ask to have alerted, and after how many ms.
// slot.push: they want alerts. slot.hid: they have the game in the background.
export const away = (s) => !!(s && s.push && s.hid)
const ORBIT_START = 60e3
// `follows` are the tables this page is up to date on (null: all of them). It knows of the others only how their orbit
// starts, so for those it asks about the first turn, while the orbit is young. The function checks before it alerts.
export function alertsDue(res, slots, seat, hidden, follows, orbitAge) {
  if (!res?.current) return []
  const here = Object.keys(slots).map(Number).filter((i) => !away(slots[i])).sort((a, b) => a - b)
  return res.current.tables.flatMap((x) => {
    const w = x.run.waiting; if (!w || !away(slots[w.id])) return []
    const mine = w.id === seat, known = !follows || follows.includes(x.key)
    if (!mine && !known && orbitAge > ORBIT_START) return []
    // One page asks at once and the others hold back a little longer each, in case that one has gone.
    const near = x.spec.seats.map((s) => s.id).filter((i) => here.includes(i)), at = near.indexOf(seat)
    const rank = mine && hidden ? 0 : at >= 0 ? at : near.length + (known ? 0 : 1 + Math.max(0, here.indexOf(seat)))
    return [{ seat: w.id, table: x.key, key: w.key, after: 300 + Math.min(rank, 4) * 2000 }]
  })
}
