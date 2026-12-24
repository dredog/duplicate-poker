// Career rating: your average tournament score, with the last five counted twice.
export function tier(x) {
  if (x >= 60) return { name: "Diamond", color: "#a855f7" }
  if (x >= 53) return { name: "Platinum", color: "#22d3ee" }
  if (x >= 48) return { name: "Gold", color: "#f1c40f" }
  if (x >= 42) return { name: "Silver", color: "#94a3b8" }
  return { name: "Bronze", color: "#cd7f32" }
}
export function rating(history) { // newest first
  if (!history.length) return null
  let s = 0, n = 0; history.forEach((h, i) => { const w = i < 5 ? 2 : 1; s += h.pct * 100 * w; n += w }); return +(s / n).toFixed(1)
}
