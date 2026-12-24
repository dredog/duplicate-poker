// The planned seat draw. A rotation in movements.js fixes which of its numbers meet in the same seat at different
// tables. This finds the best numbers to give to people, so that they are compared with each other, not only with bots.

const WIDTH = 100, kept = new WeakMap()

// How often each two numbers of a rotation are compared, and how often they share a table.
export function meetings(moves) {
  const n = moves[0].length * moves[0][0].length, grid = () => Array.from({ length: n }, () => Array(n).fill(0)), compared = grid(), together = grid()
  for (const orbit of moves) orbit.forEach((row, s) => row.forEach((p, t) => {
    row.forEach((q) => { if (q !== p) compared[p][q]++ })
    orbit.forEach((other, i) => { if (i !== s) together[p][other[t]]++ })
  }))
  return { n, compared, together }
}

// Every number of a rotation, in the order to hand them to people. However many people there are, the first ones make
// a good group, so people can sign up, enter late or leave without anyone else moving. The first comparison between
// two people is worth double, and sharing a table less often breaks ties.
// The order must never change for a rotation in use: seats in saved tournaments are worked out from it.
export function lineup(moves) {
  if (kept.has(moves)) return kept.get(moves)
  const { n, compared, together } = meetings(moves)
  const worth = (a, b) => (compared[a][b] ? compared[a][b] + 1 : 0) * 64 - together[a][b]
  // Grow the order one number at a time, keeping the WIDTH best groups of each size. A group's worth is averaged over its pairs.
  let groups = [{ order: [], mask: 0, worth: 0, sum: 0 }]
  for (let size = 1; size <= n; size++) {
    const next = new Map(), pairs = Math.max(1, size * (size - 1) / 2)
    for (const g of groups) for (let x = 0; x < n; x++) {
      if (g.mask >> x & 1) continue
      const w = g.order.reduce((a, y) => a + worth(x, y), g.worth), sum = g.sum + w / pairs, mask = g.mask | 1 << x, same = next.get(mask)
      if (!same || sum > same.sum) next.set(mask, { order: [...g.order, x], mask, worth: w, sum })
    }
    groups = [...next.values()].sort((a, b) => b.sum - a.sum || a.mask - b.mask).slice(0, WIDTH)
  }
  kept.set(moves, groups[0].order)
  return groups[0].order
}

// Give the best numbers to the people in a field already in random order, and leave the rest to the bots.
export function seatPeople(moves, order, isPerson) {
  const line = lineup(moves), out = [];
  [...order.filter(isPerson), ...order.filter((id) => !isPerson(id))].forEach((id, i) => { out[line[i]] = id })
  return out
}
