// One finished board as something to read: what happened on each street, and what one seat did in it.
import { seatName, STREETS } from "./orbit.js"

// h: one entry of an orbit's results. Returns the streets that were dealt, each with its new cards, the pot when
// it began and the actions in order. The blinds and the ante are in the first pot.
export function streetsOf(h, spec) {
  if (h.skipped) return []
  const n = h.start.length, live = []
  for (let i = 1; i <= n; i++) { const s = (h.btn + i) % n; if (h.start[s] > 0) live.push(s) }
  const [sb, bb] = live.length === 2 ? [live[1], live[0]] : live, bet = Array(n).fill(0)
  bet[sb] = Math.min(spec.sb, h.start[sb]); bet[bb] = Math.min(spec.bb, h.start[bb])
  let pot = bet[sb] + bet[bb] + Math.min(spec.ante, h.start[bb] - bet[bb])
  const last = h.showdown ? 3 : Math.max(0, ...h.hist.map((x) => x.st)), out = []
  for (let st = 0; st <= last; st++) {
    const acts = h.hist.filter((x) => x.st === st), row = { name: STREETS[st], cards: st ? h.board.slice(st === 1 ? 0 : st + 1, st + 2) : [], pot, acts }
    if (st) bet.fill(0)
    for (const x of acts) {
      const put = x.a === "b" || x.a === "r" ? x.to - bet[x.s] : x.a === "c" ? x.amt : 0
      bet[x.s] += put; pot += put
    }
    out.push(row)
  }
  out[out.length - 1].end = pot // still with any part of a last bet that nobody matched, which goes back
  return out
}
export const seatAt = (h, s) => seatName((s - h.btn + h.start.length) % h.start.length, h.start.length)

const ALL_IN = " all in"
export const actText = (x) => ({ f: "fold", x: "check", c: `call ${x.amt}`, b: `bet ${x.to}`, r: `raise to ${x.to}` }[x.a] + (x.allin ? ALL_IN : ""))
// What one seat did, street by street: "Preflop raise to 6, flop check, fold".
export function lineOf(h, s) {
  if (h.start[s] <= 0) return "Out of chips"
  const mine = h.hist.filter((x) => x.s === s)
  if (!mine.length) return h.folded[s] ? "" : "Everyone else folded"
  const parts = STREETS.map((name, st) => [name, mine.filter((x) => x.st === st).map(actText)]).filter(([, a]) => a.length).map(([name, a]) => `${name} ${a.join(", ")}`).join(" · ")
  return parts[0].toUpperCase() + parts.slice(1)
}
