// Bot decisions. A bot sees only its own cards, the board and the betting.
// Its random draws are tied to the deal and the betting so far, so the same
// betting gets the same answer from the same player type at every table.
import { CHARTS } from "./charts.data.js"
import { CHARTS2 } from "./charts.tournament.js"
import { rngFrom, evaluate } from "./cards.js"
import { legal, potOf, seatName, posOf } from "./orbit.js"
import { typeOf } from "./profiles.js"
import { plan, adapt } from "./balanced.js"

export const PLAIN = typeOf("reader").p

const val = (ch) => (ch.charCodeAt(0) - 65) / 20
const parsed = { 1: {}, 2: {} }
// v is the bot version the tournament was set up with (see profiles.js).
export const chartsOf = (bots) => (bots >= 2 ? 2 : 1)
const ver = (st) => chartsOf(st.spec.bots)
export function chart(v, depth, spot, seat, opener) {
  // Below 13 bb there are opening charts only; the 20 bb charts answer everything else.
  if (v === 2 && depth < 13) { const c = lookup(2, 10, spot, seat, opener); if (c) return c }
  return lookup(v, depth >= 70 ? 100 : depth >= 30 ? 40 : 20, spot, seat, opener)
}
function lookup(v, d, spot, seat, opener) {
  const s = seat === "UTG" ? "UTG+1" : seat, o = opener === "UTG" ? "UTG+1" : opener
  const key = `${d}|${spot}|${s}` + (o ? "|" + o : "")
  if (parsed[v][key]) return parsed[v][key]
  const raw = (v === 2 ? CHARTS2 : CHARTS)[key]
  if (!raw) return null
  const r = [...raw[0]].map(val), c = [...raw[1]].map(val)
  const tot = (a) => a.reduce((x, v, i) => x + v * combos(i), 0) / 1326
  return (parsed[v][key] = { r, c, rf: tot(r), cf: tot(c) })
}
const combos = (i) => { const a = Math.floor(i / 13), b = i % 13; return a === b ? 6 : b > a ? 4 : 12 }
export function handIndex(h) {
  let a = 12 - (h[0] >> 2), b = 12 - (h[1] >> 2); if (a > b) [a, b] = [b, a]
  return (h[0] & 3) === (h[1] & 3) ? a * 13 + b : b * 13 + a
}
// Where each starting hand ranks, 0 = best, 1 = worst, by how often the charts play it.
const PCT = (() => {
  const score = Array(169).fill(0)
  for (const k in CHARTS) { const [r, c] = CHARTS[k]; for (let i = 0; i < 169; i++) score[i] += val(r[i]) * 1.6 + val(c[i]) }
  for (let i = 0; i < 169; i++) {
    const a = Math.floor(i / 13), b = i % 13, hi = 12 - Math.min(a, b), lo = 12 - Math.max(a, b)
    score[i] += a === b ? 8 + hi * 2.2 : (hi * 1.1 + lo * .7 + (b > a ? 2.5 : 0) - Math.min(4, hi - lo) * .5) * .35
  }
  const order = score.map((_, i) => i).sort((x, y) => score[y] - score[x] || x - y), pct = Array(169)
  let run = 0; for (const i of order) { pct[i] = run / 1326; run += combos(i) }
  return pct
})()
export const handPct = (h) => PCT[handIndex(h)]
const clamp = (x, a, b) => Math.max(a, Math.min(b, x))
// Tighten or widen a chart: below 1 keeps only its best part, above 1 adds the next best hands.
const adjust = (freq, total, pct, m) => (m === 1 ? freq : m < 1 ? (pct < total * m ? Math.max(freq, .5) : 0) : pct < total * m ? Math.max(freq, .85) : freq)

export function decide(st) {
  const s = st.toAct, seat = st.spec.seats[s], base = typeOf(seat.type).p, foe = st.spec.foe
  // In practice games the bots know one player's tendencies. Everywhere else there is no foe.
  const P = foe && seat.id !== foe.id ? foe.against(base, st, st.spec.seats.findIndex((x) => x.id === foe.id), foe.read) : base
  const line = st.hist.map((h) => h.s + h.a + (h.to || "")).join(",")
  const r = rngFrom(`bot|${st.spec.key}|${st.hand}|${s}|${seat.type}|${line}`)
  const L = legal(st)
  let a = st.street === 0 ? preflop(st, s, P.weigh && st.spec.bots >= 6 ? adapt(P, st, s) : P, L, r) : postflop(st, s, P, L, r)
  if (P.slip && r() < P.slip) a = slip(a, st, L)
  if (a[0] !== "r") return a
  // Don't leave a sliver behind.
  const to = Math.round(+a.slice(1)), invested = to - st.bet[s]
  return "r" + (invested > st.chips[s] * .72 ? L.max : to)
}

// A mistake: miss a bet, pay off a small one or give up to a large one.
const slip = (a, st, L) => (a[0] === "r" ? "c" : !L.toCall ? "c" : L.toCall < potOf(st) * .4 ? "c" : "f")

function read(st) {
  const pre = st.hist.filter((h) => h.st === 0), raises = pre.filter((h) => h.a === "r")
  const first = raises.length ? pre.indexOf(raises[0]) : pre.length
  return { pre, raises, limpers: pre.slice(0, first).filter((h) => h.a === "c").length, callers: raises.length ? pre.slice(pre.indexOf(raises[raises.length - 1])).filter((h) => h.a === "c").length : 0 }
}

// Small blind raise size in big blinds, growing with the stacks.
const sbOpen = (eff) => (eff >= 70 ? 4 : eff >= 30 ? 3.5 : eff >= 18 ? 3 : 2.5)

function preflop(st, s, P, L, r) {
  const bb = st.spec.bb, h = st.hole[s], i = handIndex(h), pct = PCT[i], me = seatName(posOf(st, s), st.n)
  const mine = (st.chips[s] + st.bet[s]) / bb
  const rival = Math.max(...st.chips.map((c, j) => (j !== s && !st.folded[j] ? c + st.bet[j] : 0))) / bb
  const eff = Math.min(mine, rival), { raises, limpers, callers, pre } = read(st), v = ver(st)
  const x = r(), y = r()
  const shoveMode = P.shove > 1 && eff <= 20
  if (raises.length === 0) {
    if (me === "BB" || L.toCall === 0) {
      const alone = v === 2 && me === "BB" && limpers === 1 && seatName(posOf(st, pre.find((h) => h.a === "c").s), st.n) === "SB" && chart(v, eff, "vslimp", "BB", "SB")
      if (alone) return x < adjust(alone.r[i], alone.rf, pct, P.three) ? "r" + (eff <= 12 ? L.max : Math.round(bb * (eff < 30 ? 3 : 4))) : "c"
      const f = .13 * P.three
      return pct < f && x < .85 ? "r" + bb * (3.5 + limpers) : "c"
    }
    const c = chart(v, eff, "open", me) || chart(v, eff, "open", "SB")
    const wide = P.open * (limpers ? .62 : 1), total = c.rf + (me === "SB" ? 0 : c.cf)
    if (shoveMode && pct < c.rf * P.shove) return "r" + L.max
    const pr = adjust(c.r[i], total, pct, wide)
    if (x < pr) {
      if (y < P.limp && pct > .04) return "c"
      if (eff <= (v === 2 ? 12 : 11)) return "r" + L.max
      return "r" + Math.round(bb * ((me !== "SB" ? 2.2 : v === 2 ? sbOpen(eff) : 3) + limpers))
    }
    if (me === "SB" && !limpers && y < c.c[i] * Math.min(P.call, 1.4)) return "c"
    if (limpers && pct < total * P.call && y < .7) return "c"
    if (P.limp && pct < total * 1.35 && y < P.limp) return "c"
    return "f"
  }
  const last = raises[raises.length - 1], size = last.to / bb
  const need = L.toCall / (potOf(st) + L.toCall)
  const committed = L.toCall >= st.chips[s] * .55 || last.allin && L.toCall > bb * 6
  if (committed) {
    // Facing an all-in or close to it: compare equity against a plausible range with the price.
    const from = v === 2 && raises.length === 1 && last.allin && size <= 16 && !limpers && chart(v, 10, "open", seatName(posOf(st, last.s), st.n))
    const wide = from ? from.rf : raises.length === 1 ? (size > 60 ? .06 : size > 30 ? .1 : size > 14 ? .17 : .3) : raises.length === 2 ? (size > 60 ? .045 : size > 25 ? .07 : .13) : .035
    const e = equity(st, s, r, 110, () => [0, Math.min(1, wide * P.wide)])
    return e > need + .015 - P.loose * .7 ? "c" : "f"
  }
  if (raises.length === 1) {
    const opener = seatName(posOf(st, raises[0].s), st.n)
    const c = chart(v, eff, "vsopen", me, opener) || chart(v, eff, "vsopen", "BB", opener) || chart(v, eff, "vsopen", "BB", "BTN")
    // The charts assume a normal raise, so only a bigger one calls for tightening up.
    const big = clamp((v === 2 && opener === "SB" ? sbOpen(eff) : 2.5) / size, .35, 1), many = callers ? .8 : 1
    if (x < adjust(c.r[i], c.rf, pct, P.three * big * many)) {
      if (eff <= 25) return "r" + L.max
      const ip = posOf(st, s) === 0 || (me !== "SB" && me !== "BB")
      return "r" + Math.round(last.to * (ip ? 3 : 3.7) + callers * last.to)
    }
    const tot = c.rf + c.cf, m = P.call * (big < 1 ? big : callers && me === "BB" ? 1.1 : 1)
    if (shoveMode && pct < tot * .8) return "r" + L.max
    const cf = c.c[i] + (P.three < 1 ? c.r[i] : 0)
    return y < adjust(Math.min(1, cf), tot, pct, m) ? "c" : "f"
  }
  if (raises.length === 2 && raises[0].s === s) {
    const c = chart(v, eff, "vs3bet", me) || chart(v, eff, "vs3bet", "BTN")
    if (x < adjust(c.r[i], c.rf, pct, P.three)) return "r" + (eff <= 45 ? L.max : Math.round(last.to * 2.3))
    const cf = Math.min(1, c.c[i] + (P.three < 1 ? c.r[i] : 0))
    return y < adjust(cf, c.rf + c.cf, pct, P.call) ? "c" : "f"
  }
  const tight = raises.length === 2 ? .028 : .017
  if (pct < tight * Math.sqrt(P.three)) return raises.length >= 3 ? "r" + L.max : "r" + Math.round(last.to * 2.3)
  return pct < tight * 1.9 * P.call && L.toCall < st.chips[s] * .3 ? "c" : "f"
}

// ── After the flop ──
// How a hand ranks against random holdings on this board, 0..1. Cached per board.
let hsKey = "", hsTable = null
export function handStrength(hole, board) {
  const key = board.join()
  if (key !== hsKey) {
    const r = rngFrom("hs|" + key), used = new Set(board), t = []
    while (t.length < 160) { const a = Math.floor(r() * 52), b = Math.floor(r() * 52); if (a === b || used.has(a) || used.has(b)) continue; t.push(evaluate([a, b], board)) }
    hsKey = key; hsTable = t.sort((a, b) => a - b)
  }
  const v = evaluate(hole, board); let lo = 0, hi = hsTable.length
  while (lo < hi) { const m = lo + hi >> 1; if (hsTable[m] < v) lo = m + 1; else hi = m }
  let up = lo; while (up < hsTable.length && hsTable[up] === v) up++
  return (lo + up) / 2 / hsTable.length
}
// Cards that would make a straight or better using at least one hole card.
export function drawOuts(hole, board) {
  if (board.length > 4) return 0
  const M = 1048576, now = evaluate(hole, board); if (now >= 4 * M) return 0
  const seen = new Set([...hole, ...board]); let outs = 0
  for (let c = 0; c < 52; c++) {
    if (seen.has(c)) continue
    const nb = [...board, c], v = evaluate(hole, nb)
    if (v < 4 * M || v >= 6 * M) continue
    if (nb.length === 5 && evaluate([], nb) >= v) continue
    outs++
  }
  return outs
}

// Rough range for each rival from how they entered the pot.
function rangeOf(st, j) {
  const { pre, raises } = read(st), mine = pre.filter((h) => h.s === j), nm = seatName(posOf(st, j), st.n)
  const raised = mine.filter((h) => h.a === "r").length, called = mine.some((h) => h.a === "c")
  const n = raises.findIndex((h) => h.s === j)
  const lastMine = raises.map((h) => h.s).lastIndexOf(j)
  if (raised && lastMine >= 1) return [0, lastMine >= 2 ? .035 : .085]
  if (raised && n === 0) { const c = chart(ver(st), 100, "open", nm); const w = c ? c.rf : .3; return called ? [.01, w * .6] : [0, w] }
  if (called) return raises.length === 0 ? [.08, .6] : raises.length > 1 ? [.01, .16] : nm === "BB" ? [.05, .55] : [.03, .32]
  return raises.length ? [0, .5] : [.12, 1]
}

export function equity(st, s, r, N, rangeFn) {
  const { samples } = sample(st, s, r, N, rangeFn)
  let win = 0, tot = 0
  for (const x of samples) { tot += x.w; win += x.w * x.win }
  return tot ? win / tot : .5
}
// Possible hands for the rivals, weighted by how well each fits their betting, and how often our hand wins against them.
function sample(st, s, r, N, rangeFn) {
  const hole = st.hole[s], board = st.board, opp = []
  st.folded.forEach((f, j) => { if (!f && j !== s) opp.push(j) })
  // Preflop, only the players who already put in a raise or a call hold a range worth counting.
  const rivals = st.street === 0 ? opp.filter((j) => st.hist.some((h) => h.s === j && (h.a === "r"))).slice(-2) : opp
  const ranges = rivals.map((j) => (rangeFn || ((q) => rangeOf(st, q)))(j))
  const lines = rivals.map((j) => st.hist.filter((h) => h.s === j && h.st > 0 && (h.a !== "x")).map((h) => ({ n: h.st + 2, a: h.a, f: h.frac || 0 })))
  const boards = [null, null, null, board.slice(0, 3), board.slice(0, 4), board]
  const used = new Uint8Array(52); hole.forEach((c) => { used[c] = 1 }); board.forEach((c) => { used[c] = 1 })
  // Group hand-strength lookups by street so the cached table is not rebuilt for each sample.
  const samples = []
  for (let t = 0; t < N; t++) {
    const mark = [], hs = []
    const pick = () => { let c; do c = Math.floor(r() * 52); while (used[c]); used[c] = 1; mark.push(c); return c }
    for (const [lo, hi] of ranges) {
      let h
      for (let tries = 0; ; tries++) {
        const a = pick(), b = pick(), p = PCT[handIndex([a, b])]
        if ((p >= lo && p < hi) || tries > 40) { h = [a, b]; break }
        used[a] = 0; used[b] = 0; mark.length -= 2
      }
      hs.push(h)
    }
    const run = board.slice(); while (run.length < 5) run.push(pick())
    samples.push({ hs, run, w: 1 }); mark.forEach((c) => { used[c] = 0 })
  }
  for (let n = 3; n <= board.length; n++) lines.forEach((ln, k) => {
    const acts = ln.filter((h) => h.n === n); if (!acts.length) return
    for (const smp of samples) {
      const q = handStrength(smp.hs[k], boards[n]), d = n < 5 && q < .8 ? drawOuts(smp.hs[k], boards[n]) : 0
      for (const h of acts) {
        if (h.a === "c") smp.w *= q > .55 ? 1 : d >= 8 ? .9 : q > .35 ? .5 : .15
        else { const polar = clamp(h.f, .2, 1.3); smp.w *= q > .82 ? 1 : d >= 8 ? .75 : q > .6 ? .85 - polar * .45 : q > .35 ? .4 - polar * .15 : .33; if (h.a === "r") smp.w *= q > .85 ? 1 : .45 }
      }
    }
  })
  for (const x of samples) {
    const mine = evaluate(hole, x.run); let ties = 1, lost = false
    for (const h of x.hs) { const v = evaluate(h, x.run); if (v > mine) { lost = true; break } if (v === mine) ties++ }
    x.win = lost ? 0 : 1 / ties
  }
  return { samples, rivals }
}

// The Balanced bot from version 5. It estimates what each choice is worth in chips and takes the best one.
// How often a rival continues with a hand of strength q (0..1, d = drawing outs) against a bet of f times the pot, or a raise.
const staysBet = (q, d, f) => Math.max(q > .85 ? 1 : q > .65 ? 1 - .25 * f : q > .45 ? .8 - .5 * f : .3 - .2 * f, d >= 8 ? .9 - .2 * f : d >= 4 ? .5 - .25 * f : 0, .03)
const staysRaise = (q, d) => Math.max(q > .92 ? 1 : q > .8 ? .8 : q > .6 ? .45 : .06, d >= 8 ? .55 : 0)
function weigh(st, s, P, L, r) {
  const { samples, rivals } = sample(st, s, r, 140), pot = potOf(st), board = st.board, river = st.street === 3, bb = st.spec.bb
  const reach = Math.min(st.chips[s], Math.max(0, ...rivals.map((j) => st.chips[j] + st.bet[j] - st.bet[s]))), outs = drawOuts(st.hole[s], board)
  let lastToAct = true
  for (let i = 1; i < st.n; i++) { const j = (s + i) % st.n; if (j === (st.btn + 1) % st.n) break; if (!st.folded[j] && st.chips[j] > 0) lastToAct = false }
  let tot = 0, win = 0
  for (const x of samples) {
    tot += x.w; win += x.w * x.win
    x.q = x.hs.map((h) => handStrength(h, board)); x.d = x.hs.map((h, k) => (river || x.q[k] > .85 ? 0 : drawOuts(h, board)))
  }
  if (!tot) return "c"
  const eq = win / tot
  // Chips expected from putting in `pay` now, `over` of it on top of what rivals have already bet.
  const push = (pay, over, stays) => {
    let none = 0, w = 0, e = 0
    for (const x of samples) { let f = 1; x.hs.forEach((_, k) => { f *= 1 - (st.chips[rivals[k]] > 0 ? stays(x.q[k], x.d[k]) : 1) }); none += x.w * f; w += x.w * (1 - f); e += x.w * (1 - f) * x.win }
    const ec = w ? e / w : 0
    // Before the river a strong hand earns more on later streets and a weak one costs more.
    const later = river ? 0 : Math.min(st.chips[s] - pay, pot) * P.ahead * (ec - .5)
    return (none * pot + w * (ec * (pot + pay + over) - pay + later)) / tot - P.risk * pay
  }
  const realise = river ? 1 : (lastToAct ? .98 : .9) + (outs >= 8 ? .06 : 0)
  // `hold` credits a call before the river with the chips that later streets can still bring. Without it, small bets win too often.
  const options = [], noise = () => (r() - .5) * .06 * pot
  if (L.toCall) {
    options.push(["f", 0], ["c", eq * (realise + (river ? 0 : P.hold)) * (pot + L.toCall) - L.toCall])
    if (L.canRaise) { const pay = Math.min(reach, Math.round(L.toCall + Math.max(st.lastRaise, (pot + L.toCall) * .75))); if (pay > L.toCall) options.push(["r" + (st.bet[s] + pay), push(pay, pay - L.toCall, staysRaise)]) }
  } else {
    options.push(["c", eq * realise * pot])
    if (L.canRaise) for (const f of [.33, .66, 1]) { const pay = Math.min(reach, Math.max(bb, Math.round(pot * f))); if (pay > 0) options.push(["r" + (st.bet[s] + pay), push(pay, pay, (q, d) => staysBet(q, d, pay / pot))]) }
  }
  let best = options[0], top = -Infinity
  for (const o of options) { const v = o[1] + (o[0] === "f" ? 0 : noise()); if (v > top) { top = v; best = o } }
  return best[0]
}

function postflop(st, s, P, L, r) {
  if (P.weigh && st.spec.bots >= 6) return plan(st, s, L, r)
  if (P.weigh && st.spec.bots >= 5) return weigh(st, s, P, L, r)
  const opp = st.folded.reduce((a, f, j) => a + (!f && j !== s ? 1 : 0), 0), pot = potOf(st), bb = st.spec.bb
  const eq = equity(st, s, r, 90), he = Math.pow(eq, 1 / opp)          // heads-up equivalent
  const hs = handStrength(st.hole[s], st.board), outs = drawOuts(st.hole[s], st.board)
  const river = st.street === 3, draw = !river && outs >= 8, behind = st.chips[s]
  const raises = read(st).raises, aggressor = raises.length && raises[raises.length - 1].s === s
  let lastToAct = true
  for (let i = 1; i < st.n; i++) { const j = (s + i) % st.n; if (j === (st.btn + 1) % st.n) break; if (!st.folded[j] && st.chips[j] > 0) lastToAct = false }
  const x = r(), y = r(), z = r()
  const size = (f) => "r" + Math.round(st.cur + Math.max(bb, (pot + L.toCall) * f) + (st.cur ? L.toCall * 0 : 0))
  const trapping = P.trap && he > .82 && !river && x < P.trap
  if (L.toCall === 0) {
    if (!L.canRaise || trapping) return "c"
    const vt = (river ? .66 : .61) - P.thin
    if (he > vt) {
      if (x < clamp((he > .8 ? .86 : .7) * P.bet * (lastToAct ? 1.08 : aggressor ? 1 : .55), 0, .97)) return size((he > .85 ? [.5, .75, 1] : [.33, .5, .66])[Math.floor(y * 3)] * (1 + (P.big || 0)))
      return "c"
    }
    const crowd = Math.pow(.42, opp - 1), rb = river ? P.riverBluff : 1
    if (draw && x < clamp(.5 * P.bluff * crowd * (aggressor || lastToAct ? 1 : .5), 0, .9)) return size([.5, .66, .75][Math.floor(y * 3)])
    const air = (st.street === 1 ? (aggressor ? .5 : .16) : st.street === 2 ? .2 : .24) * (lastToAct ? 1.15 : .8)
    if (he < .5 && (river ? hs < .4 : true) && x < clamp(air * P.bluff * crowd * rb, 0, .85)) return size(st.street === 1 ? .4 : river ? .75 : .6)
    return "c"
  }
  const need = L.toCall / (pot + L.toCall)
  if (P.fit && !river && hs < .5 && !draw && z < .9) return "f"
  if (L.canRaise && !trapping) {
    const bar = river ? .88 : .81
    if (he > bar && x < clamp((he > .92 ? .75 : .5) * P.raise, .05, .95)) return size(.75)
    if (P.trap && he > .8 && st.street > 1) return size(.8)
    if (draw && opp === 1 && x < .14 * P.bluff * Math.min(P.raise, 1.5) && L.toCall < behind * .25) return size(.7)
    if (!river && hs < .45 && opp === 1 && y < .035 * P.bluff * P.raise && L.toCall < behind * .15) return size(.7)
  }
  // A call has to beat the price. Hands that can still improve get some credit for later streets.
  const later = river ? 0 : draw ? (behind > L.toCall * 3 ? .06 : .02) : outs >= 4 ? 0 : -.03
  const realise = river ? 0 : lastToAct ? .01 : -.02
  if (eq + later + realise + P.loose > need) return "c"
  // Keep enough bluff catchers that small bets don't always win.
  return hs > .5 && z < .22 * (1 + P.loose * 4) * clamp(1 - need * 2, 0, 1) && P.loose > -.05 ? "c" : "f"
}
