// Your average share of the possible matchpoints, in percent. Every tournament counts the same.
export const averagePct = (history) => (history.length ? (history.reduce((a, h) => a + h.pct, 0) / history.length) * 100 : null)
