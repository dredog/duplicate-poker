// One table playing one orbit. Stacks start equal, carry from hand to hand, and are scored at the end.
// The state depends only on the spec and the list of actions, so every device that replays
// the same actions sees the same table. Nothing here reads a clock or Math.random.
import { deal, evaluate, handName } from "./cards.js"

export const STREETS = ["preflop", "flop", "turn", "river"]
const BOARD_N = [0, 3, 4, 5]

// spec: { key, seats:[{id,name,type}], stack, sb, bb, ante, hands }
export function createOrbit(spec) {
  const n = spec.seats.length
  const st = { spec, n, hand: -1, phase: "idle", chips: Array(n).fill(spec.stack), results: [], done: false }
  startHand(st)
  return st
}

// Seat names count back from the button, as on Luckless Poker: CO, HJ, LJ, UTG+1.
export function seatName(offset, n) {
  if (n === 2) return offset === 0 ? "BTN" : "BB"
  if (offset < 3) return ["BTN", "SB", "BB"][offset]
  return ["CO", "HJ", "LJ", "UTG+1", "UTG"][n - 1 - offset] || "UTG"
}
export const posOf = (st, s) => (s - st.btn + st.n) % st.n

export function startHand(st) {
  st.hand++
  if (st.hand >= st.spec.hands) { st.done = true; st.phase = "done"; return }
  const { n, spec } = st
  st.btn = st.hand % n
  const d = deal(spec.key + "|h" + st.hand, n)
  st.hole = d.hole; st.runout = d.board; st.board = []
  st.start = st.chips.slice()
  st.folded = st.chips.map((c) => c <= 0)
  st.out = st.folded.slice()
  st.bet = Array(n).fill(0); st.total = Array(n).fill(0); st.acted = Array(n).fill(false)
  st.dead = 0; st.cur = 0; st.lastRaise = spec.bb; st.street = 0; st.hist = []; st.k = 0; st.toAct = -1
  const live = []
  for (let i = 1; i <= n; i++) { const s = (st.btn + i) % n; if (!st.folded[s]) live.push(s) }
  if (live.length < 2) { finish(st, null, false); return }
  // With only two players left the one nearer the button posts the small blind and acts first.
  const [sb, bb] = live.length === 2 ? [live[1], live[0]] : [live[0], live[1]]
  st.sbSeat = sb; st.bbSeat = bb
  put(st, sb, spec.sb); put(st, bb, spec.bb)
  const ante = Math.min(spec.ante, st.chips[bb]); st.chips[bb] -= ante; st.dead += ante
  st.cur = spec.bb
  st.phase = "play"
  advance(st, bb)
}

function put(st, s, amt) { const a = Math.min(amt, st.chips[s]); st.chips[s] -= a; st.bet[s] += a; st.total[s] += a }
export const potOf = (st) => st.dead + st.total.reduce((a, b) => a + b, 0)

export function legal(st) {
  const s = st.toAct, toCall = Math.min(Math.max(st.cur - st.bet[s], 0), st.chips[s])
  const max = st.bet[s] + st.chips[s]
  const rivals = st.chips.some((c, i) => i !== s && !st.folded[i] && c > 0)
  return { seat: s, toCall, canRaise: !st.acted[s] && st.chips[s] > toCall && rivals, min: Math.min(max, st.cur + st.lastRaise), max }
}

// Actions: "f" fold, "c" check or call, "r<total>" bet or raise to that total. Anything unusable is made legal.
export function act(st, a) {
  if (st.phase !== "play") return
  const L = legal(st), s = L.seat
  let kind = a[0], to = 0
  if (kind === "r") {
    to = Math.round(+a.slice(1))
    if (!L.canRaise || !Number.isFinite(to)) kind = "c"
    else to = Math.max(L.min, Math.min(L.max, to))
  }
  if (kind === "f" && L.toCall === 0) kind = "c"
  if (kind === "f") { st.folded[s] = true; st.hist.push({ s, st: st.street, a: "f", can: L.canRaise }) }
  else if (kind === "r") {
    const size = to - st.cur, prev = st.cur, pot = potOf(st)
    put(st, s, to - st.bet[s])
    // An all-in for less than a full raise does not let players who already acted raise again.
    if (size >= st.lastRaise) { st.lastRaise = size; st.acted.fill(false) }
    st.cur = to
    st.hist.push({ s, st: st.street, a: prev === 0 ? "b" : "r", to, frac: (to - prev) / Math.max(pot, 1), allin: st.chips[s] === 0, can: true })
  } else { put(st, s, L.toCall); st.hist.push({ s, st: st.street, a: L.toCall ? "c" : "x", amt: L.toCall, allin: L.toCall > 0 && st.chips[s] === 0, can: L.canRaise }) }
  st.acted[s] = true
  st.k++
  advance(st, s)
}

function advance(st, from) {
  const live = st.folded.reduce((a, f) => a + !f, 0)
  if (live === 1) { finish(st, st.folded.indexOf(false), false); return }
  for (let i = 1; i <= st.n; i++) {
    const s = (from + i) % st.n
    if (st.folded[s] || st.chips[s] <= 0) continue
    if (st.bet[s] < st.cur) { st.toAct = s; return }
    if (!st.acted[s]) {
      if (st.chips.some((c, j) => j !== s && !st.folded[j] && c > 0)) { st.toAct = s; return }
    }
  }
  // Street over
  if (st.street === 3) { finish(st, null, true); return }
  st.street++
  st.board = st.runout.slice(0, BOARD_N[st.street])
  st.bet.fill(0); st.acted.fill(false); st.cur = 0; st.lastRaise = st.spec.bb
  advance(st, st.btn)
}

function finish(st, sole, showdown) {
  const wins = Array(st.n).fill(0), n = st.n
  const contenders = []; st.folded.forEach((f, i) => { if (!f) contenders.push(i) })
  if (contenders.length) {
    // Hand back the part of the last bet that nobody matched.
    const top = Math.max(...st.total), who = st.total.indexOf(top), second = Math.max(0, ...st.total.filter((_, i) => i !== who))
    if (top > second && !st.folded[who]) { st.chips[who] += top - second; st.total[who] = second }
  }
  const pot = potOf(st)
  if (sole !== null) wins[sole] = pot
  else if (showdown) {
    const val = st.hole.map((h, i) => st.folded[i] ? -1 : evaluate(h, st.runout))
    const levels = [...new Set(contenders.map((i) => st.total[i]))].sort((a, b) => a - b)
    const most = Math.max(...st.total)
    levels[levels.length - 1] = Math.max(levels[levels.length - 1], most)
    let prev = 0, dead = st.dead
    for (const lv of levels) {
      let side = dead; dead = 0
      for (const t of st.total) side += Math.max(0, Math.min(t, lv) - prev)
      const elig = contenders.filter((i) => st.total[i] >= Math.min(lv, Math.max(...contenders.map((c) => st.total[c]))))
      const best = Math.max(...elig.map((i) => val[i]))
      // Odd chips go to the first winner left of the button.
      const w = elig.filter((i) => val[i] === best).sort((a, b) => ((a - st.btn - 1 + n) % n) - ((b - st.btn - 1 + n) % n))
      const share = Math.floor(side / w.length)
      w.forEach((i, j) => { wins[i] += share + (j < side - share * w.length ? 1 : 0) })
      prev = lv
    }
    st.showVals = val
  }
  wins.forEach((w, i) => { st.chips[i] += w })
  st.toAct = -1
  st.phase = "handOver"
  st.last = {
    hand: st.hand, btn: st.btn, pot, showdown, wins, net: st.chips.map((c, i) => c - st.start[i]),
    winners: wins.map((w, i) => (w > 0 ? i : -1)).filter((i) => i >= 0),
    names: showdown ? st.showVals.map((v) => (v >= 0 ? handName(v) : "")) : null,
    hole: st.hole, board: st.runout, folded: st.folded.slice(), hist: st.hist, start: st.start, skipped: contenders.length < 2 && st.hist.length === 0
  }
  st.results.push(st.last)
}
