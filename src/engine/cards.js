// Cards are integers 0..51: rank = c>>2 (0 = deuce, 12 = ace), suit = c&3.
export const RANK_CH = "23456789TJQKA"
export const SUIT_CH = ["♠", "♥", "♦", "♣"]
export const HAND_NAMES = ["High Card", "Pair", "Two Pair", "Trips", "Straight", "Flush", "Full House", "Quads", "Straight Flush"]

// String-seeded generator. Any change to the key gives an unrelated sequence.
export function rngFrom(key) {
  let h1 = 1779033703, h2 = 3144134277, h3 = 1013904242, h4 = 2773480762
  for (let i = 0; i < key.length; i++) {
    const k = key.charCodeAt(i)
    h1 = h2 ^ Math.imul(h1 ^ k, 597399067); h2 = h3 ^ Math.imul(h2 ^ k, 2869860233)
    h3 = h4 ^ Math.imul(h3 ^ k, 951274213); h4 = h1 ^ Math.imul(h4 ^ k, 2716044179)
  }
  h1 = Math.imul(h3 ^ (h1 >>> 18), 597399067); h2 = Math.imul(h4 ^ (h2 >>> 22), 2869860233)
  h3 = Math.imul(h1 ^ (h3 >>> 17), 951274213); h4 = Math.imul(h2 ^ (h4 >>> 19), 2716044179)
  let a = h1 ^ h2 ^ h3 ^ h4, b = h2 ^ h1, c = h3 ^ h1, d = h4 ^ h1
  const next = () => {
    a |= 0; b |= 0; c |= 0; d |= 0
    const t = (a + b | 0) + d | 0
    d = d + 1 | 0; a = b ^ b >>> 9; b = c + (c << 3) | 0; c = (c << 21 | c >>> 11); c = c + t | 0
    return (t >>> 0) / 4294967296
  }
  for (let i = 0; i < 12; i++) next()
  return next
}

export function shuffle(a, r) {
  for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); const t = a[i]; a[i] = a[j]; a[j] = t }
  return a
}
export const newDeck = () => Array.from({ length: 52 }, (_, i) => i)

// One deal: the same hole cards for each seat and the same five board cards at every table.
export function deal(key, seats) {
  const d = shuffle(newDeck(), rngFrom("deal|" + key))
  const hole = []
  for (let s = 0; s < seats; s++) hole.push([d[s * 2], d[s * 2 + 1]])
  return { hole, board: d.slice(seats * 2, seats * 2 + 5) }
}

const straightHigh = (mask) => {
  for (let h = 12; h >= 4; h--) if (((mask >> (h - 4)) & 31) === 31) return h
  return (mask & 0x100f) === 0x100f ? 3 : -1
}
const topBits = (mask, n) => { let v = 0; for (let r = 12; r >= 0 && n > 0; r--) if (mask >> r & 1) { v = v * 16 + r + 1; n--; } while (n-- > 0) v *= 16; return v }

const cnt = new Int8Array(13), sm = new Int32Array(4), sc = new Int8Array(4)
// Best five cards out of 5 to 7. A higher number is a better hand; equal numbers split.
export function evaluate(a, b) {
  cnt.fill(0); sm.fill(0); sc.fill(0)
  let mask = 0
  for (let k = 0; k < 2; k++) { const cs = k ? b : a; for (let i = 0; i < cs.length; i++) { const c = cs[i], r = c >> 2, s = c & 3; cnt[r]++; sm[s] |= 1 << r; sc[s]++; mask |= 1 << r } }
  const M = 1048576 // 16^5
  let fl = -1
  for (let s = 0; s < 4; s++) if (sc[s] >= 5) fl = s
  if (fl >= 0) { const h = straightHigh(sm[fl]); if (h >= 0) return 8 * M + h }
  let q = -1, t1 = -1, t2 = -1, p1 = -1, p2 = -1
  for (let r = 12; r >= 0; r--) {
    const n = cnt[r]
    if (n === 4) q = q < 0 ? r : q
    else if (n === 3) { if (t1 < 0) t1 = r; else if (t2 < 0) t2 = r }
    else if (n === 2) { if (p1 < 0) p1 = r; else if (p2 < 0) p2 = r }
  }
  if (q >= 0) return 7 * M + (q + 1) * 16 + topBits(mask & ~(1 << q), 1)
  if (t1 >= 0 && (t2 >= 0 || p1 >= 0)) return 6 * M + (t1 + 1) * 16 + Math.max(t2, p1) + 1
  if (fl >= 0) return 5 * M + topBits(sm[fl], 5)
  const st = straightHigh(mask); if (st >= 0) return 4 * M + st
  if (t1 >= 0) return 3 * M + (t1 + 1) * 256 + topBits(mask & ~(1 << t1), 2)
  if (p2 >= 0) return 2 * M + ((p1 + 1) * 16 + p2 + 1) * 16 + topBits(mask & ~(1 << p1) & ~(1 << p2), 1)
  if (p1 >= 0) return M + (p1 + 1) * 4096 + topBits(mask & ~(1 << p1), 3)
  return topBits(mask, 5)
}
export const handName = (v) => HAND_NAMES[Math.floor(v / 1048576)]
