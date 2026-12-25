import { shuffle } from "./cards.js"
// Which bots, types, charts and seat draw a tournament is played with. It is stored with each tournament as `bots`, because
// games are worked out again from the saved actions: a change that alters what any bot does or who sits where needs a new number
// here, with the old behaviour kept for the old number. Tournaments without the field use version 1.
export const BOTS = 6
// From this version people are placed so that they often hold the same seat at different tables (see draw.js). Before it, seats were random.
export const PLANNED = 3
// Player types, using the names from Luckless Poker.
// Numbers multiply or shift the plain way of playing, which is all ones and zeros. Before version 5 that was the Balanced bot.
// From version 5 Balanced also weighs what each choice after the flop is worth (`weigh`, see bots.js). `ahead` is how much it
// counts on later streets, `risk` what it holds back for being raised, and `hold` how much less it gives up to bets before the river.
// Version 6 has its own numbers in balanced.js. `lead` and `wide` are set only there.
const base = { open: 1, limp: 0, call: 1, three: 1, bet: 1, bluff: 1, raise: 1, loose: 0, thin: 0, riverBluff: 1, trap: 0, fit: 0, shove: 1, slip: 0, weigh: 0, ahead: 0, risk: 0, hold: 0, wide: 1, lead: 0 }
const T = (name, how, beat, p) => ({ name, how, beat, p: { ...base, ...p } })
export const TYPES = {
  balanced: T("Balanced", "The toughest opponent. Weighs what each bet, call and fold is worth, and goes after the other players' habits.", "It learns from how you play, so mix up your game and win your chips from the others.", { weigh: 1, ahead: .5, risk: .1, hold: .2 }),
  nearly: T("Nearly Balanced", "Tries to play like Balanced but works by rules of thumb. Calls a little too much and makes regular mistakes.", "Bet your good hands for value. Its mistakes add up over an orbit.", { open: .95, call: 1.2, three: .8, bet: .85, bluff: .8, raise: .8, loose: .03, slip: .07 }),
  station: T("Calling Station", "Calls far too much on every street. Seldom bluffs or raises.", "Value bet more often and bigger. Don't bluff it.", { open: .75, limp: .4, call: 2.1, three: .3, bet: .6, bluff: .15, raise: .25, loose: .15 }),
  nit: T("Nit", "Enters few pots, re-raises only premium hands and gives up to pressure.", "Take its blinds and small pots. Get out when it bets big.", { open: .55, call: .5, three: .45, bluff: .3, raise: .7, loose: -.09, thin: -.05 }),
  maniac: T("Maniac", "Opens, re-raises, bluffs and value bets far more than the charts do.", "Call lighter with medium hands and be ready for large pots.", { open: 1.7, call: 1.25, three: 2.4, bet: 1.35, bluff: 2.3, raise: 2, loose: .03, thin: .1 }),
  lag: T("LAG", "Loose aggressive. Plays more hands than the charts and bets and re-raises often, but keeps its hand selection.", "Call down lighter, re-raise your best hands and don't try to bluff it back.", { open: 1.25, call: 1.1, three: 1.6, bet: 1.2, bluff: 1.5, raise: 1.4, loose: .01, thin: .04 }),
  tag: T("TAG", "Tight aggressive. Picks fewer hands than the charts and keeps the pressure on with them.", "Respect its range. It rarely gives up cheaply.", { open: .8, call: .75, three: 1.1, bet: 1.2, bluff: 1.1, raise: 1.1, loose: -.02 }),
  limper: T("Limper", "Often just calls the big blind first in, then plays passively.", "Raise its limps. Believe its bets.", { limp: .75, call: 1.5, three: .4, bet: .6, bluff: .25, raise: .4, loose: .04 }),
  trapper: T("Trapper", "Checks and calls with its best hands, then raises late.", "A check isn't weakness. A late raise is strength.", { trap: .75 }),
  rarely: T("Rarely Bluffs", "Bluffs too little, above all on the river.", "Fold medium hands to its big bets.", { bluff: .3, riverBluff: .1 }),
  shover: T("Short-Stack Shover", "With 20 big blinds or less it moves all in with too many hands.", "Call its all-ins wider than the charts suggest.", { shove: 1.9 }),
}
// Never drawn as an opponent.
export const STANDIN = "standin"
const HIDDEN = {
  // Plays for a person who is away. Sound but soft: passive, a little too curious, and with regular mistakes.
  standin: T("Stand-in", "Plays for someone who is away.", "", { open: .85, limp: .15, call: 1.3, three: .5, bet: .65, bluff: .4, raise: .5, loose: .05, slip: .15 }),
  // Practice games only: Balanced, but adjusting to one player's tendencies (see exploit.js).
  reader: T("Exploiter", "Plays by the charts until it knows you, then goes after your habits.", "Change the habit.", {}),
  // Removed in version 2, kept so that older tournaments still work.
  fit: T("Fit or Fold", "Sees many flops, then continues only with a pair or a real draw.", "One flop bet wins often. If it stays, it has something.", { call: 1.8, three: .5, bluff: .3, bet: .8, fit: 1 }),
}
export const typeOf = (k) => TYPES[k] || HIDDEN[k] || TYPES.balanced
// `saved` is the name kept with an old result, for a type that no longer exists.
export const typeName = (k, saved) => (TYPES[k] || HIDDEN[k])?.name || saved || k
// How often a random draw picks each type. The order matters for replaying old draws.
const WEIGHTS = {
  1: { balanced: 34, station: 15, nit: 13, maniac: 13, tag: 8, fit: 6, limper: 5, trapper: 3, rarely: 3, shover: 2 },
  2: { balanced: 36, station: 16, nit: 14, maniac: 14, tag: 8, limper: 5, trapper: 3, rarely: 3, shover: 2 },
  // Half Balanced, and the first version with Loose Aggressive.
  4: { balanced: 50, station: 11, nit: 10, maniac: 9, lag: 7, tag: 5, limper: 3, trapper: 2, rarely: 2, shover: 1 },
  // Splits Balanced into the toughest bot and those who fall short of it.
  5: { balanced: 40, nearly: 15, station: 11, nit: 9, maniac: 8, lag: 6, tag: 5, limper: 2, trapper: 2, rarely: 1, shover: 1 },
}
// Draw a type for each of n bots. Each type turns up in proportion to its weight, so a field always
// has plenty of Balanced bots; which types get the leftover seats, and who sits where, is random.
export function drawTypes(n, r, v = BOTS) {
  const W = WEIGHTS[v >= 5 ? 5 : v >= 4 ? 4 : v >= 2 ? 2 : 1], ks = shuffle(Object.keys(W), r), sum = ks.reduce((a, k) => a + W[k], 0), out = [], u = r()
  let i = 0, top = W[ks[0]]
  for (let j = 0; j < n; j++) { const x = ((j + u) / n) * sum; while (x >= top && i < ks.length - 1) top += W[ks[++i]]; out.push(ks[i]) }
  return shuffle(out, r)
}
export const BOT_NAMES = ["Old Ray", "Dex", "Nina", "Marta", "Vic", "Frank", "Larry", "Amy", "Rick", "Sara", "Gus", "Tess", "Omar", "June", "Walt", "Ivy", "Hank", "Rosa", "Cole", "Bea", "Earl", "Mina", "Theo", "Lola", "Saul", "Kit", "Nora", "Buck", "Pia", "Otis", "Faye", "Zeke"]
