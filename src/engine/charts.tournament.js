// The charts bots use since version 2: the Luckless Poker charts, with changes where published tournament
// solutions with a big blind ante (12.5% per player, close to our 10 ante) clearly differ.
// How often to open and defend at each depth was checked against:
//   simplegto.com/learn/preflop-statistics        8-max tournament opens, 15 to 100 bb, and big blind defence
//   gtopreflop.com/posts/blind-vs-blind-strategy  small blind first in, big blind against a limp
//   pokercoaching.com/preflop-charts              10 bb hand lists for each seat
// At 20 bb and up the opening charts were already within about 3 points of those, so they are unchanged.
import { CHARTS } from "./charts.data.js"
const R = "AKQJT98765432", at = (ch) => R.indexOf(ch)
const cell = (a, b, suited) => (suited ? Math.min(a, b) * 13 + Math.max(a, b) : Math.max(a, b) * 13 + Math.min(a, b))

// "22+", "A2s+", "KTo+", "98s", "A2s-A7s" (same first card) and "55-66" into grid positions.
export function hands(text) {
  const out = new Set()
  for (const part of text.split(",").map((x) => x.trim()).filter(Boolean)) {
    const [lo, hiText] = part.replace("+", "").split("-"), a = at(lo[0]), b = at(lo[1]), s = lo[2] === "s"
    if (a === b) { const top = part.endsWith("+") ? 0 : hiText ? at(hiText[0]) : a; for (let i = top; i <= a; i++) out.add(i * 14) }
    else { const top = part.endsWith("+") ? a + 1 : hiText ? at(hiText[1]) : b; for (let i = top; i <= b; i++) out.add(cell(a, i, s)) }
  }
  return out
}
// Layers of [percent, hands]; a later layer never replaces an earlier one.
function grid(...layers) {
  const v = Array(169).fill(0), set = new Set()
  for (const [p, text] of layers) for (const i of hands(text)) if (!set.has(i)) { set.add(i); v[i] = p }
  return v
}
const code = (v) => v.map((x) => String.fromCharCode(65 + Math.round(x / 5))).join("")
const raw = (s) => [...s].map((c) => (c.charCodeAt(0) - 65) * 5)
const NONE = code(Array(169).fill(0)), open = (text) => [code(grid([100, text])), NONE]

// 10 bb, first in. Everything here is all in, apart from the small blind's calls.
const jam = grid([100, "22+,A2s+,K2s+,Q5s+,J7s+,T7s+,97s+,86s+,76s,65s,A2o+,K2o+,Q7o+,J8o+,T8o+"])
const play = grid([100, "22+,A2s+,K2s+,Q2s+,J2s+,T2s+,92s+,82s+,72s+,62s+,52s+,42s+,32s,A2o+,K2o+,Q2o+,J2o+,T4o+,95o+,86o+,75o+,65o"])
// Big blind when only the small blind has called: raise about 40%, check the rest.
const limp = grid([100, "77+,A8s+,KTs+,QTs+,JTs,ATo+,KJo+"], [75, "55-66,A2s-A7s,K5s-K9s,Q8s-Q9s,J8s-J9s,T8s-T9s,97s-98s,86s-87s,75s-76s,65s,54s,A8o-A9o,KTo,QTo+,JTo"], [45, "A2o-A7o,K5o-K9o,Q8o-Q9o,J8o-J9o,T8o-T9o,98o,87o,22-44,K2s-K4s,Q5s-Q7s,J7s,T7s"], [25, "K2o-K4o,Q2o-Q7o,J2o-J7o,96s,85s,74s,64s,53s,43s,97o,86o,76o,65o,54o,Q2s-Q4s"])
const vslimp = [code(limp), code(limp.map((x) => 100 - x))]
// 40 bb, big blind against a small blind raise: keep our raises and add the calls the 20 bb chart already makes.
const [r40, c40] = CHARTS["40|vsopen|BB|SB"], c20 = raw(CHARTS["20|vsopen|BB|SB"][1]), r = raw(r40)
const wider = raw(c40).map((x, i) => Math.max(x, Math.min(c20[i], 100 - r[i])))

// A few 20 bb big blind entries (K5o, Q5o, K4o) add up to more than 100%: keep the raise and trim the call.
const trimmed = Object.fromEntries(Object.entries(CHARTS).map(([k, [a, b]]) => { const x = raw(a); return [k, [a, code(raw(b).map((y, i) => Math.min(y, 100 - x[i])))]] }))

export const CHARTS2 = {
  ...trimmed,
  "10|open|UTG+1": open("33+,A2s+,K9s+,Q9s+,J9s+,T9s,A9o+,KJo+,QJo"),
  "10|open|LJ": open("22+,A2s+,K9s+,Q9s+,J9s+,T9s,98s,A7o+,KTo+,QJo"),
  "10|open|HJ": open("22+,A2s+,K9s+,Q9s+,J9s+,T8s+,98s,A3o+,KTo+,QJo,JTo"),
  "10|open|CO": open("22+,A2s+,K6s+,Q8s+,J8s+,T8s+,98s,A2o+,KTo+,QTo+,JTo"),
  "10|open|BTN": open("22+,A2s+,K2s+,Q5s+,J6s+,T6s+,97s+,87s,A2o+,K7o+,QTo+,JTo"),
  "10|open|SB": [code(jam), code(play.map((x, i) => Math.max(0, x - jam[i])))],
  "40|vsopen|BB|SB": [r40, code(wider)],
  ...Object.fromEntries(["100", "40", "20", "10"].map((d) => [`${d}|vslimp|BB|SB`, vslimp])),
}
