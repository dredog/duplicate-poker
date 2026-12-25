// International Match Points, bridge's score for team events, on our own scale made for stacks of about 100 big blinds.
// New events are set up with imps: 2, which means scale 2 and places decided by IMPs, with matchpoints shown second.
// Events without it use scale 1 and places decided by matchpoints, and keep both, so their results stay the same.
export const IMPS = 2
export const impsOf = (t) => t.imps || 1
// Which score decides places, cuts and masterpoints.
export const mainScore = (t) => (impsOf(t) >= 2 ? "imps" : "mp")
// The win bonus, a touch of matchpoints: every comparison won adds this many IMPs, however small the lead, and every one lost
// takes off as many. A tie stays 0. To change it for new events, change this number. Each event is saved with its own (`win`),
// so events already set up keep theirs, and those saved without one have none. The daily tournament has its own in schedule.js.
export const WIN_BONUS = 3
export const winOf = (t) => t.win || 0
// Scale 2: a lead of more than this many big blinds is worth 1, 2, 3 ... 23 IMPs, and IMP_TOP or more is worth 24.
// Over 818 simulated tournaments every step came up, and the middle comparison (9.5 bb) is worth 4.
export const IMP_OVER = [1, 3, 5.5, 8.5, 12, 16, 21, 26, 32, 39, 46, 54, 63, 72, 82, 92, 103, 115, 127, 140, 154, 169, 184], IMP_TOP = 200
// Scale 1: a lead of at least this many big blinds is worth 1, 2, 3 ... 16 IMPs.
const FIRST = [2, 5, 9, 14, 20, 27, 35, 44, 54, 65, 77, 88, 100, 113, 130, 150]
// A missed orbit costs about as many IMPs as a player who averages 40% loses per orbit in simulations (0.85 on scale 1, 1.14 on scale 2).
export const MISSED_IMPS = -1
// With a win bonus it also costs what that player loses in bonuses: ahead in 40% of comparisons and behind in 60%.
export const missedImps = (win) => MISSED_IMPS - win / 5

const near = 1e-9
export const toImps = (bb, v = IMPS) => {
  const lead = Math.abs(bb)
  const n = v === 1 ? FIRST.filter((x) => lead > x - near).length : IMP_OVER.filter((x) => lead > x + near).length + (lead > IMP_TOP - near)
  return bb < 0 ? 0 - n : n
}
// Cross-IMPs: turn each comparison into IMPs, with the win bonus if there is one, then average them.
export const crossImps = (mine, others, bb, v = IMPS, win = 0) => others.reduce((a, o) => a + toImps((mine - o) / bb, v) + win * Math.sign(mine - o), 0) / others.length
// Places by one score, 1 being best. Equal scores share a place.
export const sharedPlaces = (totals) => totals.map((x) => 1 + totals.filter((y) => y - x > 1e-9).length)
// Best first, for rows with imps, pct (the overall matchpoint share) and diff. IMP ties go to matchpoints, and matchpoint ties to diff.
const gap = (x) => Math.round(x * 1e9)
export const byScore = (main) => (a, b) => (main === "imps" && gap(b.imps - a.imps)) || gap((b.pct ?? 0) - (a.pct ?? 0)) || b.diff - a.diff
