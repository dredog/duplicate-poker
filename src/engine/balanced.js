// The Balanced bot from version 6. It keeps a picture of every rival: which hands they play, how often they bet
// with nothing, and how often they call. The picture starts as the average player and is adjusted to what is known about that rival
// (`traits`, the same numbers as in profiles.js, all 1 or 0 for an average player). It then takes the most valuable action.
//
// What it may know is the same for every Balanced bot at every table, and no more than a person in the event can see:
// a bot's type where the event shows types, and otherwise how a player has played in the orbits already finished, at all tables.
// Everything here is part of version 6, and so are countHand and countSpots, which it learns from. Changing any number changes hands already played, so that needs a new version.
import { evaluate } from "./cards.js"
import { potOf, seatName, posOf } from "./orbit.js"
import { chart, handPct, handStrength, drawOuts, PLAIN } from "./bots.js"
import { typeOf, STANDIN } from "./profiles.js"
import { emptyStats, countHand } from "./stats.js"
import { emptyCoach, countSpots } from "./coach.js"

// How much a hand counts on later streets, and the share of a bet held back for what the picture gets wrong.
const AHEAD = .3, RISK = .2, HOLD = .1, RCALL = .05, SIZES = [.33, .66, 1]

const clamp = (x, a, b) => Math.max(a, Math.min(b, x))
export const traitsOf = (st, j) => st.spec.reads?.[st.spec.seats[j].id] || PLAIN

// ── How players act after the flop, measured over 3,500 orbits of the bots together ──
// q: strength against random hands, 0..1. d: cards that make a straight or better. f: the bet as a share of the pot.
// Chance of calling or raising a bet.
export function stays(q, d, f, t, river) {
  const c = .75 + .39 * Math.log(clamp(f, .15, 3)) + (river ? .04 : d >= 8 ? -.6 : d >= 4 ? -.17 : 0) - t.loose * 1.6 - (t.call - 1) * .06
  return clamp(1 / (1 + Math.exp((c - q) * 7.5)), .01, .995)
}
// Chance of betting when nobody has.
const at = (pts, q) => { for (let i = 1; i < pts.length; i++) if (q <= pts[i][0]) { const [a, x] = pts[i - 1], [b, y] = pts[i]; return x + (y - x) * (q - a) / (b - a) } return pts[pts.length - 1][1] }
const FLOP = [[0, .17], [.5, .18], [.68, .26], [.8, .42], [.88, .61], [.96, .76], [1, .76]], TURN = [[0, .11], [.5, .1], [.68, .16], [.8, .39], [.88, .64], [.96, .72], [1, .72]], RIVER = [[0, .28], [.2, .22], [.37, .12], [.5, .02], [.68, .1], [.8, .34], [.88, .61], [.96, .72], [1, .72]]
function bets(q, d, n, t) {
  const p = at(n === 3 ? FLOP : n === 4 ? TURN : RIVER, q)
  const x = clamp(d >= 8 && q < .7 ? (n === 3 ? .42 : .22) * t.bluff : q > .6 ? p * t.bet : p * t.bluff, .01, .95)
  return t.lead ? clamp(1 / (1 + (1 / x - 1) * Math.exp(-t.lead)), .01, .97) : x
}
const raises = (q, d, t) => clamp((q > .92 ? .27 : q > .85 ? .05 : d >= 8 ? .06 : q < .4 ? .02 : .005) * t.raise, .002, .9)

// The hands a rival can hold from how they entered the pot, as a slice of all hands from best to worst.
function rangeOf(st, j, t) {
  const pre = st.hist.filter((h) => h.st === 0), rs = pre.filter((h) => h.a === "r"), mine = pre.filter((h) => h.s === j), nm = seatName(posOf(st, j), st.n)
  const called = mine.some((h) => h.a === "c"), first = rs.findIndex((h) => h.s === j), last = rs.map((h) => h.s).lastIndexOf(j)
  if (last >= 1) return [0, clamp((last >= 2 ? .035 : .085) * t.three, .015, .5)]
  if (first === 0) { const c = chart(2, 100, "open", nm), w = clamp((c ? c.rf : .3) * t.open, .04, .9); return called ? [.01, clamp(w * .6 * t.call, .04, .8)] : [0, w] }
  if (called) return rs.length === 0 ? [.08 / t.open, .75] : rs.length > 1 ? [.01, clamp(.17 * t.call, .05, .6)] : nm === "BB" ? [.05, clamp(.58 * t.call, .2, .95)] : [.03, clamp(.32 * t.call, .1, .85)]
  return rs.length ? [0, .5] : [.12, 1]
}

// The size of the bet each call was facing, as a share of the pot before it.
function prices(st) {
  const out = new Map(); let f = 0
  for (const h of st.hist) { if (h.a === "b" || h.a === "r") f = h.frac; else if (h.a === "c") out.set(h, f) }
  return out
}

export function plan(st, s, L, r) {
  const { board, street, hist } = st, hole = st.hole[s], river = street === 3, pot = potOf(st), bb = st.spec.bb
  const rivals = []; st.folded.forEach((f, j) => { if (!f && j !== s) rivals.push(j) })
  const T = rivals.map((j) => traitsOf(st, j)), ranges = rivals.map((j, k) => rangeOf(st, j, T[k]))
  const used = new Uint8Array(52); hole.forEach((c) => { used[c] = 1 }); board.forEach((c) => { used[c] = 1 })
  const N = 140, samples = []
  for (let i = 0; i < N; i++) {
    const mark = [], hs = []
    const pick = () => { let c; do c = Math.floor(r() * 52); while (used[c]); used[c] = 1; mark.push(c); return c }
    for (const [lo, hi] of ranges) for (let tries = 0; ; tries++) {
      const a = pick(), b = pick(), p = handPct([a, b])
      if ((p >= lo && p < hi) || tries > 40) { hs.push([a, b]); break }
      used[a] = 0; used[b] = 0; mark.length -= 2
    }
    const run = board.slice(); while (run.length < 5) run.push(pick())
    mark.forEach((c) => { used[c] = 0 })
    const mine = evaluate(hole, run); let ties = 1, lost = false
    for (const h of hs) { const v = evaluate(h, run); if (v > mine) { lost = true; break } if (v === mine) ties++ }
    samples.push({ hs, w: 1, win: lost ? 0 : 1 / ties, q: [], d: [] })
  }
  const faced = prices(st)
  // Weigh each sample by how well it fits what the rivals have done, street by street.
  for (let n = 3; n <= board.length; n++) {
    const b = board.slice(0, n), acts = rivals.map((j) => hist.filter((h) => h.s === j && h.st + 2 === n)), now = n === board.length
    rivals.forEach((_, k) => {
      if (!acts[k].length && !now) return
      for (const x of samples) {
        const q = handStrength(x.hs[k], b), d = n < 5 && q < .85 ? drawOuts(x.hs[k], b) : 0
        for (const h of acts[k]) {
          const f = faced.get(h) || .6
          x.w *= h.a === "x" ? 1 - bets(q, d, n, T[k]) : h.a === "b" ? bets(q, d, n, T[k]) : h.a === "r" ? raises(q, d, T[k]) : Math.max(.01, stays(q, d, f, T[k], n === 5) - raises(q, d, T[k]))
        }
        if (now) { x.q[k] = q; x.d[k] = d }
      }
    })
  }
  let tot = 0, win = 0; for (const x of samples) { tot += x.w; win += x.w * x.win }
  const eq = win / tot, outs = drawOuts(hole, board)
  const reach = Math.min(st.chips[s], Math.max(0, ...rivals.map((j) => st.chips[j] + st.bet[j] - st.bet[s])))
  let lastToAct = true
  for (let i = 1; i < st.n; i++) { const j = (s + i) % st.n; if (j === (st.btn + 1) % st.n) break; if (!st.folded[j] && st.chips[j] > 0) lastToAct = false }
  // Chips expected from putting in `pay` now: rivals fold, call or raise. `on` is the chance that one continues.
  const push = (pay, over, on) => {
    let none = 0, w = 0, e = 0, wr = 0, er = 0
    for (const x of samples) {
      let f = 1, c = 1
      rivals.forEach((j, k) => { const t = T[k], go = st.chips[j] > 0 ? on(x.q[k], x.d[k], t) : 1; f *= 1 - go; c *= st.chips[j] > pay && pay < st.chips[s] ? 1 - Math.min(go, raises(x.q[k], x.d[k], t)) : 1 })
      const up = 1 - c, call = Math.max(0, 1 - f - up)
      none += x.w * f; w += x.w * call; e += x.w * call * x.win; wr += x.w * up; er += x.w * up * x.win
    }
    const ec = w ? e / w : 0, later = river ? 0 : Math.min(st.chips[s] - pay, pot) * AHEAD * (ec - .5)
    // Raised: give up, or call the usual size.
    const more = Math.min(st.chips[s] - pay, pot + pay + over), xr = wr ? er / wr : 0, raised = Math.max(-pay, xr * (pot + pay + over + 2 * more) - pay - more)
    return (none * pot + w * (ec * (pot + pay + over) - pay + later) + wr * raised) / tot - RISK * pay
  }
  const realise = river ? 1 : (lastToAct ? .98 : .9) + (outs >= 8 ? .06 : 0)
  const options = [], noise = () => (r() - .5) * .06 * pot
  if (L.toCall) {
    options.push(["f", 0], ["c", eq * (realise + (river ? RCALL : HOLD)) * (pot + L.toCall) - L.toCall])
    if (L.canRaise) for (const m of [.6, 1]) {
      const pay = Math.min(reach, Math.round(L.toCall + Math.max(st.lastRaise, (pot + L.toCall) * m))), f = (pay - L.toCall) / (pot + L.toCall)
      // Someone who has bet already shows some strength, which the samples' weights hold; they call a raise a little less freely than a bet.
      if (pay > L.toCall) options.push(["r" + (st.bet[s] + pay), push(pay, pay - L.toCall, (q, d, t) => stays(q, d, f * 1.3, t, river))])
    }
  } else {
    options.push(["c", eq * realise * pot])
    if (L.canRaise) for (const f of SIZES) {
      const pay = Math.min(reach, Math.max(bb, Math.round(pot * f)))
      if (pay > 0) options.push(["r" + (st.bet[s] + pay), push(pay, pay, (q, d, t) => stays(q, d, pay / pot, t, river))])
    }
  }
  let best = options[0], top = -Infinity
  for (const o of options) { const v = o[1] + (o[0] === "f" ? 0 : noise()); if (v > top) { top = v; best = o } }
  return best[0]
}

// Before the flop: how the charts bend for the players who matter in this spot.
export function adapt(P, st, s) {
  const pre = st.hist.filter((h) => h.st === 0), rs = pre.filter((h) => h.a === "r"), last = rs[rs.length - 1], q = { ...P }
  if (!rs.length) {
    // Raise wider when the players still to act fold a lot, tighter when they call or re-raise a lot.
    const left = []; for (let i = 1; i < st.n; i++) { const j = (s + i) % st.n; if (!st.folded[j] && !pre.some((h) => h.s === j)) left.push(traitsOf(st, j)) }
    for (const t of left) q.open *= clamp(1 - .25 * (t.call - 1) - .12 * (t.three - 1), .8, 1.18) ** (2 / Math.max(2, left.length))
    if (pre.some((h) => h.a === "c")) q.open *= 1.3
    return q
  }
  const t = traitsOf(st, last.s)
  if (last.s === s) return P
  if (rs.length === 1) { q.three *= clamp(t.open ** 1.1 * (1 - .15 * (t.call - 1)), .4, 2.2); q.call *= clamp(t.open ** .5, .65, 1.35); q.wide = clamp(t.open, .5, 1.9) }
  else { q.call *= clamp(t.three ** .5, .6, 1.6); q.three *= clamp(t.three ** .7, .5, 2); q.wide = clamp(t.three, .45, 2.4) }
  return q
}

// ── Getting to know the players ──
// What players do on average, and how many chances at that rate count beside what someone was seen doing: early on nearly everything is average.
const NORM = { 5: [.22, .15, .09], 6: [.19, .13, .08], 7: [.17, .11, .075], 8: [.16, .11, .07] }, AFQ = .47, FOLDS = .5, LEAD = .32 // LEAD: bets when nobody has yet
const SEEN = { hands: 40, three: 30, afq: 30, folds: 25, lead: 15 }
export const newRecord = () => [emptyStats(), emptyCoach(), [0, 0]]
// Hands that the stand-in played for a person say nothing about them. A bot's own moves carry the same mark, so those always count.
export function record([s, c, lead], h, seat, spec) {
  const bot = !spec.seats[seat].human
  countHand(h, seat, s, bot)
  if (!bot && h.hist.some((x) => x.s === seat && x.auto)) return
  countSpots(c, h, seat, spec.bots, spec.bb)
  for (const x of h.hist) if (x.s === seat && x.st > 0 && x.can && (x.a === "x" || x.a === "b")) { lead[1]++; if (x.a === "b") lead[0]++ }
}
export function traitsFrom([s, c, lead], players) {
  const [pfr, flat, three] = NORM[clamp(players, 5, 8)], mix = (did, n, norm, k) => (did + norm * k) / (n + k)
  const odds = (p) => Math.log(p / (1 - p)), ratio = (did, n, norm, k) => clamp(mix(did, n, norm, k) / norm, .3, 2.6)
  const x = mix(...s.afq, AFQ, SEEN.afq) - AFQ, folds = mix(s.fcb[0] + c.late[0], s.fcb[1] + c.late[1], FOLDS, SEEN.folds)
  return { ...PLAIN, open: ratio(...s.pfr, pfr, SEEN.hands), call: ratio(s.vpip[0] - s.pfr[0], s.vpip[1], flat, SEEN.hands), three: ratio(...s.three, three, SEEN.three),
    raise: Math.exp(3 * x), lead: odds(mix(...lead, LEAD, SEEN.lead)) - odds(LEAD), loose: clamp((FOLDS - folds) * .5, -.12, .18) }
}
// The picture of everyone at a table when an orbit starts. auto: people whose seats the stand-in plays. seen: records by player.
export const readsFor = (seats, { shown, auto = {}, seen = {} }) => Object.fromEntries(seats.map((p) => [p.id, p.human && auto[p.id] ? typeOf(STANDIN).p : !p.human && shown ? typeOf(p.type).p : seen[p.id] ? traitsFrom(seen[p.id], seats.length) : PLAIN]))
