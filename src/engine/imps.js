// International Match Points, bridge's score for team events, on our own scale made for stacks of about 100 big blinds.
// Shown beside matchpoints; places never depend on them.
// New events are set up with imps: 2. Events without it were played on scale 1 and keep it, so their results stay the same.
export const IMPS = 2
export const impsOf = (t) => t.imps || 1
// Scale 2: a lead of more than this many big blinds is worth 1, 2, 3 ... 23 IMPs, and IMP_TOP or more is worth 24.
// Over 818 simulated tournaments every step came up, and the middle comparison (9.5 bb) is worth 4.
export const IMP_OVER = [1, 3, 5.5, 8.5, 12, 16, 21, 26, 32, 39, 46, 54, 63, 72, 82, 92, 103, 115, 127, 140, 154, 169, 184], IMP_TOP = 200
// Scale 1: a lead of at least this many big blinds is worth 1, 2, 3 ... 16 IMPs.
const FIRST = [2, 5, 9, 14, 20, 27, 35, 44, 54, 65, 77, 88, 100, 113, 130, 150]
// A missed orbit costs about as many IMPs as a player who averages 40% loses per orbit in simulations (0.85 on scale 1, 1.14 on scale 2).
export const MISSED_IMPS = -1

const near = 1e-9
export const toImps = (bb, v = IMPS) => {
  const lead = Math.abs(bb)
  const n = v === 1 ? FIRST.filter((x) => lead > x - near).length : IMP_OVER.filter((x) => lead > x + near).length + (lead > IMP_TOP - near)
  return bb < 0 ? 0 - n : n
}
// Cross-IMPs: turn each comparison into IMPs, then average them.
export const crossImps = (mine, others, bb, v = IMPS) => others.reduce((a, o) => a + toImps((mine - o) / bb, v), 0) / others.length
// Places by IMPs, 1 being best. Equal totals share a place.
export const impPlaces = (totals) => totals.map((x) => 1 + totals.filter((y) => y - x > 1e-9).length)
