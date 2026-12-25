// Player feedback. Two sources: how a player's stats differ from the Balanced bot's in this same game, and how
// each board went against the other people and bots who held the same cards in the same seat.
import { chart, chartsOf, handIndex } from "./bots.js"
import { seatName } from "./orbit.js"
import { BASELINE, BY_SIZE, USUAL } from "./baseline.js"

// ── What gets counted ──
// Five ways a board can part from the same cards at another table. Each is [boards, total bb gained, total of squares].
export const SITS = {
  pass: { you: "You folded before the flop, they played" },
  enter: { you: "You played, they folded before the flop" },
  quit: { you: "You folded after the flop, they stayed to the end" },
  hang: { you: "You stayed to the end, they folded after the flop" },
  same: { you: "Neither of you folded" },
}
const SPOTS = ["oLoose", "oTight", "dLoose", "dTight", "limp", "late"]  // [times, chances], see countSpots
export const emptyCoach = () => ({ all: [0, 0, 0], ...Object.fromEntries(Object.keys(SITS).map((k) => [k, [0, 0, 0]])), ...Object.fromEntries(SPOTS.map((k) => [k, [0, 0]])), best: [], worst: [] })

const tenth = (x) => Math.round(x * 10) / 10
const put = (a, x) => { a[0]++; a[1] = tenth(a[1] + x); a[2] = tenth(a[2] + x * x) }
const how = (h, s) => (!h.folded[s] ? "end" : h.hist.some((x) => x.s === s && x.a === "f" && x.st === 0) ? "pre" : "post")
const sitOf = (me, them) => (me === "pre" ? (them === "pre" ? null : "pass") : them === "pre" ? "enter" : me === "post" ? (them === "end" ? "quit" : null) : them === "post" ? "hang" : "same")
const KEEP = { worst: 4, best: 2 }, MIN_SWING = 5
const keepTop = (list, ex, side) => { list.push(ex); list.sort((a, b) => (side === "worst" ? a.x - b.x : b.x - a.x)); list.length = Math.min(list.length, KEEP[side]) }
const counted = (h, s) => { const mine = h.hist.filter((x) => x.s === s); return h.start[s] > 0 && mine.length > 0 && !mine.some((x) => x.auto) }

// v: the bot version, which says which charts apply. bb: the big blind in chips. h: my result for one board. others: results of the same board and seat elsewhere.
export function countBoard(c, h, s, others, tag, v, bb) {
  if (!counted(h, s)) return c
  countSpots(c, h, s, v, bb)
  const them = others.filter((o) => o.start[s] > 0 && o.hist.some((x) => x.s === s))
  if (!them.length) return c
  const mine = h.net[s] / bb, mean = (a) => a.reduce((x, y) => x + y, 0) / a.length, groups = {}
  for (const o of them) { const k = sitOf(how(h, s), how(o, s)); if (k) (groups[k] = groups[k] || []).push(o.net[s] / bb) }
  put(c.all, mine - mean(them.map((o) => o.net[s] / bb)))
  for (const k in groups) {
    const their = mean(groups[k]), x = mine - their
    put(c[k], x)
    const n = h.start.length, ex = { ...tag, c: h.hole[s].slice(), p: seatName((s - h.btn + n) % n, n), k, n: groups[k].length, me: tenth(mine), them: tenth(their), x: tenth(x) }
    if (x <= -MIN_SWING) keepTop(c.worst, ex, "worst"); else if (x >= MIN_SWING) keepTop(c.best, ex, "best")
  }
  return c
}

// Decisions that can be judged without the other tables.
export function countSpots(c, h, s, v, bb) {
  const add = (k, did) => { c[k][1]++; if (did) c[k][0]++ }, n = h.start.length, at = (x) => seatName((x - h.btn + n) % n, n)
  // Bets faced on the turn and river.
  let bet = false, street = 0
  for (const x of h.hist) {
    if (x.st !== street) { street = x.st; bet = false }
    if (x.st >= 2 && x.s === s && bet) add("late", x.a === "f")
    if (x.a === "b" || x.a === "r") bet = true
  }
  // The first decision before the flop, against the opening chart. Only spots the charts cover: nobody in yet, or one normal-sized raise.
  const pre = h.hist.filter((x) => x.st === 0), i = pre.findIndex((x) => x.s === s); if (i < 0) return c
  const before = pre.slice(0, i).filter((x) => x.a !== "f"), me = at(s), my = pre[i]
  if (before.length > 1 || (before.length && (before[0].a !== "r" || before[0].to > 3 * bb)) || (!before.length && me === "BB")) return c
  const eff = Math.min(h.start[s], Math.max(...h.start.filter((_, j) => j !== s && !pre.slice(0, i).some((x) => x.s === j && x.a === "f")))) / bb
  const ch = before.length ? chart(chartsOf(v), eff, "vsopen", me, at(before[0].s)) : chart(chartsOf(v), eff, "open", me); if (!ch) return c
  const j = handIndex(h.hole[s]), r = ch.r[j], play = r + ch.c[j], d = before.length ? "d" : "o"
  if (play <= .02) add(d + "Loose", my.a !== "f")
  else if (play >= .95) add(d + "Tight", my.a === "f")
  if (!before.length && r >= .95 && my.a !== "f") add("limp", my.a === "c")
  return c
}

// Every scored orbit so far, for one player.
export function playerCoach(res, id) {
  const c = emptyCoach()
  res.orbits.forEach((o, g) => {
    const k = o.tables.findIndex((t) => t.spec.seats.some((x) => x.id === id && x.human)); if (k < 0) return
    const s = o.tables[k].spec.seats.findIndex((x) => x.id === id), rs = o.tables.map((t) => t.run.st.results)
    rs[k].forEach((h, b) => countBoard(c, h, s, rs.filter((_, j) => j !== k).map((r) => r[b]), { o: g + 1, b: b + 1 }, o.tables[k].spec.bots || 1, o.tables[k].spec.bb))
  })
  return c
}
// Older records have no coach block.
export function addCoach(a, b, from = {}) {
  if (!b) return a
  for (const k of ["all", ...Object.keys(SITS), ...SPOTS]) if (b[k]) a[k] = a[k].map((x, i) => (k in SITS || k === "all" ? tenth(x + b[k][i]) : x + b[k][i]))
  for (const side in KEEP) for (const ex of b[side] || []) keepTop(a[side], { ...ex, ...from }, side)
  return a
}

// ── What it means ──
// lo/hi: how far from Balanced counts as a tendency. w: how much the stat is worth. Strategy sites put VPIP, PFR,
// 3-bet, steals and aggression first, and warn against reading any stat from fewer than about ten chances.
const T = (src, off, w, hi, lo) => ({ src, off, w, hi, lo })
const say = (title, hurts, fix, sit) => ({ title, hurts, fix, sit })
export const TENDENCIES = {
  vpip: T("stats", .07, 1.3,
    say("You play too many hands", "Opponents can raise you with better hands and bet for value more often, because yours are weaker on average.", "Fold the weakest hands first, above all from early seats and against a raise. The charts show where to stop.", "enter"),
    say("You play too few hands", "Opponents can raise your blinds freely and fold whenever you wake up.", "Open more hands from CO and BTN, where fewer players are left to act.", "pass")),
  pfr: T("stats", .06, 1.2,
    say("You raise too often before the flop", "Opponents can re-raise and call you with more hands.", "Drop the weakest opens from early seats. Keep the late ones.", "enter"),
    say("You raise too little before the flop", "You give the blinds a cheap flop and seldom win the pot at once.", "When you're first in, raise the hands you would have called with, or fold them.", null)),
  three: T("stats", .045, 1.1,
    say("You 3-bet too often", "Opponents can 4-bet you or call with hands that beat your weaker ones.", "Keep your strongest hands and a few suited bluffs. Call or fold the rest.", null),
    say("You seldom 3-bet", "When you do re-raise, everyone knows you have a big hand. When you don't, they see a cheap flop.", "Re-raise your best hands every time, and add a few suited aces and connectors.", null)),
  f3b: T("stats", .14, .9,
    say("You fold too often to a 3-bet", "Opponents can re-raise your opens with anything and win at once.", "Call more in position with pairs and suited hands, or open a little tighter.", null),
    say("You rarely fold to a 3-bet", "Opponents can re-raise only strong hands and you'll pay them.", "Let go of the weaker half of your opens, above all out of position.", null)),
  steal: T("stats", .13, 1,
    say("You steal too often", "The blinds can re-raise you with more hands.", "Cut the weakest hands from the SB and CO first.", null),
    say("You rarely steal the blinds", "You pass up the easiest chips in the game. With the ante in, each steal wins 2.5 big blinds.", "When everyone folds to you in CO, BTN or SB, raise far more often than from an early seat.", "pass")),
  fsteal: T("stats", .13, 1,
    say("You give up your blinds too easily", "Late seats can raise with nearly anything when you're in the blinds.", "Defend the BB with more suited and connected hands. The ante gives you a good price.", "pass"),
    say("You defend your blinds with too much", "Late seats can raise bigger with good hands and get paid.", "Fold the weakest offsuit hands, above all in the SB.", "enter")),
  cbet: T("stats", .17, .8,
    say("You c-bet too often", "Opponents can call or raise your flop bets with modest hands, because you often have nothing.", "Check more when several players see the flop, or when the board suits the caller.", null),
    say("You c-bet too little", "When you check, opponents know you missed and can take the pot.", "After raising, bet about a third of the pot on dry, high-card flops, even when you missed.", null)),
  fcb: T("stats", .13, 1,
    say("You fold too often to a flop bet", "Opponents can bet every flop against you, whatever they hold.", "Stay in with any pair, and with ace-high or a draw when the bet is small.", "quit"),
    say("You rarely fold to a flop bet", "Opponents can bet good hands bigger, and stop bluffing.", "Fold hands with no pair and no draw. They seldom improve.", "hang")),
  late: T("coach", .14, 1,
    say("You fold too often on the turn and river", "Opponents can call the flop, or bet it, and then bet again to push you out.", "Against a half-pot bet you need to be good only one time in four. Call with your better middling hands.", "quit"),
    say("You call too much on the turn and river", "Opponents can bet every decent hand for value and never need to bluff.", "Big late bets are usually strong. Fold one weak pair unless the price is very good.", "hang")),
  afq: T("stats", .12, 1.1,
    say("You bet and raise too much after the flop", "Opponents can check their good hands and let you bet for them.", "Check hands that can win a showdown but can't take a raise.", null),
    say("You are too passive after the flop", "Opponents see cards cheaply and lose little when you have the best hand.", "Bet when you would be happy to be called by a worse hand. Raise your strong hands instead of calling.", "same")),
  wtsd: T("stats", .11, 1.1,
    say("You go to showdown too often", "Opponents can bet thinner for value and leave out the bluffs.", "Before calling the river, name two worse hands that would bet this way. If you can't, fold.", "hang"),
    say("You rarely reach a showdown", "Opponents can keep betting until you give up.", "Check and call more with middling pairs instead of folding them to the second bet.", "quit")),
}
const valueOf = (k, stats, coach) => (TENDENCIES[k].src === "coach" ? coach[k] : stats[k])
const MIN_CHANCES = 10
// What Balanced would do at the same mix of table sizes, because fewer players means looser play. Hands without
// a size, from before sizes were kept, are compared with Balanced overall.
export function baseOf(k, stats) {
  const row = BY_SIZE[k], n = stats[k]?.[1]; if (!row || !n || !stats.size) return BASELINE[k]
  const known = Object.keys(row).map(Number), near = (x) => known.reduce((a, b) => (Math.abs(b - x) < Math.abs(a - x) ? b : a))
  let sum = 0, split = 0
  for (const x in stats.size) { const c = stats.size[x][k][1]; sum += c * row[near(+x)]; split += c }
  return (sum + Math.max(0, n - split) * BASELINE[k]) / Math.max(n, split)
}
// How sure the numbers are: standard errors away from Balanced.
export function measure(k, stats, coach) {
  const [did, n] = valueOf(k, stats, coach), base = baseOf(k, stats)
  if (n < MIN_CHANCES) return null
  const p = did / n, d = p - base
  return { k, p, n, did, base, d, z: d / Math.sqrt(base * (1 - base) / n) }
}
// Balanced itself trips a rule about once in three reports of 250 hands at these limits.
const Z = 2.1, CLEAR = 3, MIN_BOARDS = 6
// t compares the player with what Balanced gains in the same situation.
const sitStat = (k, a) => {
  const [n, sum, sq] = a, mean = n ? sum / n : 0, sd = n > 1 ? Math.sqrt(Math.max(0, sq / n - mean * mean) * n / (n - 1)) : 0, usual = USUAL[k]
  return { k, n, mean, usual, t: sd ? (mean - usual) / (sd / Math.sqrt(n)) : 0 }
}
export const situations = (coach) => Object.keys(SITS).map((k) => sitStat(k, coach[k])).filter((x) => x.n)

export const TOP = 3
// The leaks worth working on, biggest first. Tendencies that say the same thing are given once.
const FAMILY = [["vpip", "pfr", "steal", "fsteal"], ["fcb", "late", "wtsd"], ["afq", "cbet"], ["three"], ["f3b"]]
export function advise(stats, coach) {
  const found = []
  for (const k in TENDENCIES) {
    const m = measure(k, stats, coach), t = TENDENCIES[k]; if (!m || Math.abs(m.d) < t.off || Math.abs(m.z) < Z) continue
    const words = m.d > 0 ? t.hi : t.lo, sit = words.sit && coach[words.sit][0] >= MIN_BOARDS ? sitStat(words.sit, coach[words.sit]) : null
    // Losing boards to the same cards make a leak weigh more, winning them makes it weigh less.
    const cost = sit ? Math.max(.4, Math.min(1.6, 1 - sit.t * .25)) : 1
    found.push({ ...m, ...words, name: k, sitStat: sit, clear: Math.abs(m.z) >= CLEAR && m.n >= 25, score: t.w * Math.min(2.5, Math.abs(m.d) / t.off) * Math.min(1, Math.abs(m.z) / 3) * cost })
  }
  found.sort((a, b) => b.score - a.score)
  const used = new Set(), out = []
  for (const f of found) { const g = FAMILY.findIndex((x) => x.includes(f.name)); if (used.has(g)) continue; used.add(g); out.push(f) }
  return out.slice(0, TOP)
}
// Tendencies as numbers from -1 to 1 for the bots that play against them. Few chances pull a number toward 0.
export function readOf(stats, coach) {
  const out = {}
  for (const k in TENDENCIES) {
    const [did, n] = valueOf(k, stats, coach), base = baseOf(k, stats), p = (did + base * 15) / (n + 15)
    out[k] = Math.round(Math.max(-1, Math.min(1, (p - base) / (TENDENCIES[k].off * 2))) * 100) / 100
  }
  return out
}
