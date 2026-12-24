import { shuffle } from "./cards.js"
// Player types, using the names from Luckless Poker. `w` is how often a random draw picks the type.
// Numbers multiply or shift what the Balanced bot does. The Balanced bot is all ones and zeros.
const base = { open: 1, limp: 0, call: 1, three: 1, bet: 1, bluff: 1, raise: 1, loose: 0, thin: 0, riverBluff: 1, trap: 0, fit: 0, shove: 1 }
const T = (name, w, how, beat, p) => ({ name, w, how, beat, p: { ...base, ...p } })
export const TYPES = {
  balanced: T("Balanced", 34, "Follows the charts before the flop, then bets, calls and bluffs at even rates.", "No built-in leak. Play sound poker and wait for its rules of thumb to go wrong.", {}),
  station: T("Calling Station", 15, "Calls far too much on every street. Seldom bluffs or raises.", "Value bet more often and bigger. Don't bluff it.", { open: .75, limp: .4, call: 2.1, three: .3, bet: .6, bluff: .15, raise: .25, loose: .15 }),
  nit: T("Nit", 13, "Enters few pots, re-raises only premium hands and gives up to pressure.", "Take its blinds and small pots. Get out when it bets big.", { open: .55, call: .5, three: .45, bluff: .3, raise: .7, loose: -.09, thin: -.05 }),
  maniac: T("Maniac", 13, "Opens, re-raises, bluffs and value bets far more than the charts do.", "Call lighter with medium hands and be ready for large pots.", { open: 1.7, call: 1.25, three: 2.4, bet: 1.35, bluff: 2.3, raise: 2, loose: .03, thin: .1 }),
  tag: T("Tight Aggressive", 8, "Picks fewer hands than the charts and keeps the pressure on with them.", "Respect its range. It rarely gives up cheaply.", { open: .8, call: .75, three: 1.1, bet: 1.2, bluff: 1.1, raise: 1.1, loose: -.02 }),
  fit: T("Fit or Fold", 6, "Sees many flops, then continues only with a pair or a real draw.", "One flop bet wins often. If it stays, it has something.", { call: 1.8, three: .5, bluff: .3, bet: .8, fit: 1 }),
  limper: T("Limper", 5, "Often just calls the big blind first in, then plays passively.", "Raise its limps. Believe its bets.", { limp: .75, call: 1.5, three: .4, bet: .6, bluff: .25, raise: .4, loose: .04 }),
  trapper: T("Trapper", 3, "Checks and calls with its best hands, then raises late.", "A check isn't weakness. A late raise is strength.", { trap: .75 }),
  rarely: T("Rarely Bluffs", 3, "Bluffs too little, above all on the river.", "Fold medium hands to its big bets.", { bluff: .3, riverBluff: .1 }),
  shover: T("Short-Stack Shover", 2, "With 20 big blinds or less it moves all in with too many hands.", "Call its all-ins wider than the charts suggest.", { shove: 1.9 }),
}
// Draw a type for each of n bots. Each type turns up in proportion to its weight, so a field always
// has plenty of Balanced bots; which types get the leftover seats, and who sits where, is random.
export function drawTypes(n, r) {
  const ks = shuffle(Object.keys(TYPES), r), sum = ks.reduce((a, k) => a + TYPES[k].w, 0), out = [], u = r()
  let i = 0, top = TYPES[ks[0]].w
  for (let j = 0; j < n; j++) { const x = ((j + u) / n) * sum; while (x >= top && i < ks.length - 1) top += TYPES[ks[++i]].w; out.push(ks[i]) }
  return shuffle(out, r)
}
export const BOT_NAMES = ["Old Ray", "Dex", "Nina", "Marta", "Vic", "Frank", "Larry", "Amy", "Rick", "Sara", "Gus", "Tess", "Omar", "June", "Walt", "Ivy", "Hank", "Rosa", "Cole", "Bea", "Earl", "Mina", "Theo", "Lola", "Saul", "Kit", "Nora", "Buck", "Pia", "Otis", "Faye", "Zeke"]
