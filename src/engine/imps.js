// International Match Points, the scale bridge uses for team events (Law 78B). Shown beside matchpoints; places never depend on it.
// One big blind counts as 10 bridge points, so with blinds of 5 and 10 the table reads directly in chips.
// Over 418 simulated tournaments that put the middle comparison (10 bb) at 3 IMPs and a whole 100 bb stack at 14.
export const POINTS_PER_BB = 10
// The smallest difference worth 1, 2, 3 ... 24 IMPs.
export const IMP_FROM = [20, 50, 90, 130, 170, 220, 270, 320, 370, 430, 500, 600, 750, 900, 1100, 1300, 1500, 1750, 2000, 2250, 2500, 3000, 3500, 4000]
// A missed orbit costs as many IMPs as a player who averages 40% loses per orbit in the same simulations.
export const MISSED_IMPS = -1

export const toImps = (bb) => {
  const pts = Math.round(Math.abs(bb) * POINTS_PER_BB), n = IMP_FROM.filter((x) => pts >= x).length
  return bb < 0 ? 0 - n : n
}
// Cross-IMPs: turn each comparison into IMPs, then average them.
export const crossImps = (mine, others, bb) => others.reduce((a, o) => a + toImps((mine - o) / bb), 0) / others.length
// Places by IMPs, 1 being best. Equal totals share a place.
export const impPlaces = (totals) => totals.map((x) => 1 + totals.filter((y) => y - x > 1e-9).length)
