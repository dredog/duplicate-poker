// Player stats, counted from finished hands. A stat is [times done, chances to do it], so games add up exactly.
// A hand counts when the player made at least one decision in it. Walks are left out, and so is any
// hand where the clock or the autopilot acted for the player.

// How each stat is shown. `kind` "ratio" is a plain number, the rest are percentages.
export const STATS = [
  { group: "Before the flop", items: [
    { key: "vpip", name: "VPIP", how: "Hands where you put chips in by choice before the flop. Posting a blind doesn't count." },
    { key: "pfr", name: "PFR", how: "Hands you raised before the flop." },
    { key: "limp", name: "Limp", how: "How often you just called the big blind when nobody had come in yet." },
    { key: "three", name: "3-bet", how: "How often you re-raised when facing one raise." },
    { key: "f3b", name: "Fold to 3-bet", how: "How often you folded after your open was re-raised." },
    { key: "steal", name: "Steal", how: "How often you raised from CO, BTN or SB when everyone before you folded." },
    { key: "fsteal", name: "Fold to steal", how: "How often you folded a blind to a raise from CO, BTN or SB when nobody else had come in." },
  ] },
  { group: "After the flop", items: [
    { key: "af", name: "Aggression factor", kind: "ratio", how: "Bets and raises for each call you made." },
    { key: "afq", name: "Aggression frequency", how: "Bets and raises as a share of all your bets, raises, calls and folds." },
    { key: "cbet", name: "C-bet", how: "How often you bet the flop after making the last raise before it, when nobody bet ahead of you." },
    { key: "fcb", name: "Fold to c-bet", how: "How often you folded to a flop bet from the player who made the last raise before it." },
    { key: "wtsd", name: "WTSD", how: "Went to showdown: how often you got there after seeing the flop." },
    { key: "wsd", name: "W$SD", how: "Won at showdown: how often you won chips there. Split pots count." },
  ] },
]
const KEYS = STATS.flatMap((g) => g.items.map((x) => x.key))
export const emptyStats = () => ({ hands: 0, ...Object.fromEntries(KEYS.map((k) => [k, [0, 0]])) })
export function addStats(a, b) {
  a.hands += b.hands || 0
  for (const k of KEYS) if (b[k]) { a[k][0] += b[k][0]; a[k][1] += b[k][1] }
  return a
}
// null when there was never a chance to do it.
export const statValue = (s, k) => (s[k][1] ? s[k][0] / s[k][1] : null)

// h: one entry of an orbit's results. s: the seat. c: the counters to add to.
// `auto` counts hands played by the clock, the autopilot or a bot too.
export function countHand(h, s, c, auto = false) {
  const mine = h.hist.filter((x) => x.s === s)
  if (!mine.length || (!auto && mine.some((x) => x.auto))) return c
  const add = (k, did) => { c[k][1]++; if (did) c[k][0]++ }
  const n = h.start.length, off = (s - h.btn + n) % n
  const pre = h.hist.filter((x) => x.st === 0), flop = h.hist.filter((x) => x.st === 1)
  c.hands++
  const myPre = pre.filter((x) => x.s === s)
  if (myPre.length) {
    add("vpip", myPre.some((x) => x.a === "c" || x.a === "r"))
    add("pfr", myPre.some((x) => x.a === "r"))
  }
  const late = (o) => o === 0 || o === 1 || (o === n - 1 && n > 3)
  let raises = 0, opener = -1, entered = false, saw3 = false, stolen = false
  for (const x of pre) {
    if (x.s === s) {
      if (!entered && x.can && off !== 2) add("limp", x.a === "c")
      // On the button, in the cutoff or in the small blind, with nobody in yet.
      if (!entered && raises === 0 && x.can && late(off)) add("steal", x.a === "r")
      if (raises === 1 && opener !== s && x.can) add("three", x.a === "r")
      if (raises === 1 && stolen && (off === 1 || off === 2)) add("fsteal", x.a === "f")
      if (raises === 2 && opener === s && !saw3) { saw3 = true; add("f3b", x.a === "f") }
    }
    if (x.a === "r" && ++raises === 1) { opener = x.s; stolen = !entered && late((x.s - h.btn + n) % n) }
    else if (x.a === "c") stolen = false
    if (x.a === "r" || x.a === "c") entered = true
  }
  const last = pre.filter((x) => x.a === "r").pop()?.s
  let bets = 0, bettor = -1, metCbet = false
  for (const x of flop) {
    if (x.s === s) {
      if (last === s && bets === 0) add("cbet", x.a === "b")
      if (bets === 1 && bettor === last && last !== s && !metCbet) { metCbet = true; add("fcb", x.a === "f") }
    }
    if (x.a === "b" || x.a === "r") { bets++; bettor = x.s }
  }
  for (const x of mine) if (x.st > 0 && x.a !== "x") {
    const hit = x.a === "b" || x.a === "r"
    add("afq", hit)
    if (hit) c.af[0]++; else if (x.a === "c") c.af[1]++
  }
  const shown = h.showdown && !h.folded[s]
  if (!myPre.some((x) => x.a === "f") && (flop.length || h.showdown)) {
    add("wtsd", shown)
    if (shown) add("wsd", h.wins[s] > 0)
  }
  return c
}

// Everything one player has done so far in a tournament, from what compute() returned.
export function playerStats(res, id) {
  const c = emptyStats(), orbits = res.current ? [...res.orbits, res.current] : res.orbits
  for (const o of orbits) for (const { spec, run } of o.tables) {
    const s = run.done ? spec.seats.findIndex((x) => x.id === id && x.human) : -1
    if (s >= 0) for (const h of run.st.results) countHand(h, s, c)
  }
  return c
}

// Stats for everyone in the event, bots included, from its first `orbits` finished orbits: { id: counters }.
// A person's stats leave out hands that a bot or the clock played for them, also those from before they came in late.
export function eventStats(res, orbits = res.orbits.length) {
  const all = Object.fromEntries(res.players.map((p) => [p.id, emptyStats()]))
  for (const o of res.orbits.slice(0, orbits)) for (const { spec, run } of o.tables) spec.seats.forEach((x, s) => {
    if (x.human === res.players[x.id].human) for (const h of run.st.results) countHand(h, s, all[x.id], !x.human)
  })
  return all
}

// Names that differ only in capitals or spacing are the same player.
export const userKey = (name) => (name || "").trim().replace(/\s+/g, " ").toLowerCase()

// The saved form: one record for each player in each tournament, replaced as the tournament goes on.
export function statRecord(t, res, id, now) {
  const p = res.players[id], c = playerStats(res, id)
  return {
    id: `${t.id}_${id}`, user: userKey(p.name), name: p.name, game: t.id, title: t.name || "", live: !!t.live, at: now,
    orbits: p.pct.length, pct: p.pct.reduce((a, b) => a + b, 0), place: p.out ? p.out.place : 0, of: res.players.length, ...c,
  }
}
// Is record `a` further along than `b`? A finished tournament is never replaced.
export const isNewer = (a, b) => !b || (!b.place && a.hands >= b.hands && a.orbits >= b.orbits && (a.hands > b.hands || a.orbits > b.orbits || a.place > 0))

// Which of the site's player types someone plays most like, as a key of TYPES, or null with too few hands.
// VPIP, PFR and aggression decide it, because they settle soonest and say the most about a player.
// The cut-offs come from measuring the bots with these same stats at 5 to 7 players with an ante, where
// everyone plays more hands than in the usual 6-max guides. `npm run types` prints the measurements.
// Hands needed before anything is said about a player's tendencies: the type tag, the coach's advice and practice.
export const TAG_HANDS = 500
export function playerType(s) {
  if (s.hands < TAG_HANDS) return null
  const vpip = statValue(s, "vpip") || 0, pfr = statValue(s, "pfr") || 0, limp = statValue(s, "limp") || 0, afq = statValue(s, "afq") ?? .45
  if (vpip < .21) return "nit"
  if (pfr < vpip * .42) return limp > .25 ? "limper" : "station"
  if (vpip > .37 && afq > .52) return "maniac"
  if (vpip > .36 && afq < .35) return "station"
  if (vpip < .28 && afq > .47) return "tag"
  return "balanced"
}
