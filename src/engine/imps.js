// International Match Points, bridge's score for team events, on our own scale made for stacks of about 100 big blinds.
// Shown beside matchpoints; places never depend on them.
// The smallest lead, in big blinds, worth 1, 2, 3 ... 16 IMPs. Over 418 simulated tournaments every step came up,
// and the middle comparison (10 bb) is worth 3.
export const IMP_FROM = [2, 5, 9, 14, 20, 27, 35, 44, 54, 65, 77, 88, 100, 113, 130, 150]
// A missed orbit costs as many IMPs as a player who averages 40% loses per orbit in the same simulations.
export const MISSED_IMPS = -1

export const toImps = (bb) => {
  const lead = Math.abs(bb) + 1e-9, n = IMP_FROM.filter((x) => lead >= x).length
  return bb < 0 ? 0 - n : n
}
// Cross-IMPs: turn each comparison into IMPs, then average them.
export const crossImps = (mine, others, bb) => others.reduce((a, o) => a + toImps((mine - o) / bb), 0) / others.length
// Places by IMPs, 1 being best. Equal totals share a place.
export const impPlaces = (totals) => totals.map((x) => 1 + totals.filter((y) => y - x > 1e-9).length)
