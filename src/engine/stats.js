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
const counters = () => ({ hands: 0, ...Object.fromEntries(KEYS.map((k) => [k, [0, 0]])) })
// `size` holds the same counters again for each number of seats at the table, because fewer players means looser play.
export const emptyStats = () => ({ ...counters(), size: {} })
function sum(a, b) {
  a.hands += b.hands || 0
  for (const k of KEYS) if (b[k]) { a[k][0] += b[k][0]; a[k][1] += b[k][1] }
}
export function addStats(a, b) {
  sum(a, b)
  for (const n in b.size) sum((a.size[n] = a.size[n] || counters()), b.size[n])
  return a
}
// null when there was never a chance to do it.
export const statValue = (s, k) => (s[k][1] ? s[k][0] / s[k][1] : null)

// h: one entry of an orbit's results. s: the seat. c: the counters to add to.
// `auto` counts hands played by the clock, the autopilot or a bot too.
export function countHand(h, s, c, auto = false) {
  const mine = h.hist.filter((x) => x.s === s)
  if (!mine.length || (!auto && mine.some((x) => x.auto))) return c
  const n = h.start.length, off = (s - h.btn + n) % n, both = [c, (c.size[n] = c.size[n] || counters())]
  const add = (k, did) => both.forEach((x) => { x[k][1]++; if (did) x[k][0]++ })
  const pre = h.hist.filter((x) => x.st === 0), flop = h.hist.filter((x) => x.st === 1)
  both.forEach((x) => { x.hands++ })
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
    if (hit || x.a === "c") both.forEach((b) => { b.af[hit ? 0 : 1]++ })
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
    orbits: p.pct.length, pct: p.pct.reduce((a, b) => a + b, 0), place: p.out ? p.out.place : 0, of: res.players.length, main: p.main, imps: p.imps, ...(p.pts != null ? { pts: p.pts } : {}), ...c,
  }
}
// Is record `a` further along than `b`? A finished tournament is never replaced.
export const isNewer = (a, b) => !b || (!b.place && a.hands >= b.hands && a.orbits >= b.orbits && (a.hands > b.hands || a.orbits > b.orbits || a.place > 0))

// `at` is when a record was last saved. `last` is when its newest hands were played, which can be long before: a game's
// score still changes while others play it. A record saved again with no new hands keeps the date it had.
export const playedAt = (r) => r.last || r.at
export const keepDate = (rec, old) => ({ ...rec, last: old && old.hands >= rec.hands ? Math.min(playedAt(old), playedAt(rec)) : playedAt(rec) })
// The finished tournaments among a player's records, newest first, for the front page.
export const pastEvents = (rows) => rows.filter((r) => r.place > 0 && r.orbits > 0).sort((a, b) => playedAt(b) - playedAt(a))
  .map((r) => ({ id: r.game, name: r.title || "Against bots", date: playedAt(r), place: r.place, of: r.of, pct: r.pct / r.orbits, main: r.main || "pct", imps: r.imps || 0, ...(r.pts != null ? { pts: r.pts } : {}) }))
// The time ranges stats can be shown for, in months. 0 is all time. Events show a player's last month.
export const RANGES = [1, 2, 3, 6, 12, 0], EVENT_MONTHS = 1
// The same day and time `months` earlier, or the last day of that month where it is shorter.
export function monthsBefore(now, months) {
  const d = new Date(now), day = d.getDate()
  d.setDate(1); d.setMonth(d.getMonth() - months)
  d.setDate(Math.min(day, new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate()))
  return d.getTime()
}
// The records with hands played in the last `months`. A tournament counts whole, by its newest hands.
export const within = (rows, months, now) => (months ? rows.filter((r) => playedAt(r) >= monthsBefore(now, months)) : rows)

// What the Balanced bot plays at each table size, with the ante: the yardstick for "loose" and "tight".
// `npm run types` prints these. Run it again after changing the bots.
export const TYPICAL = {
  4: { vpip: .44, pfr: .26, three: .11 }, 5: { vpip: .37, pfr: .22, three: .09 }, 6: { vpip: .32, pfr: .19, three: .08 },
  7: { vpip: .28, pfr: .17, three: .07 }, 8: { vpip: .27, pfr: .16, three: .07 }, 9: { vpip: .26, pfr: .14, three: .065 },
}
export const typical = (n) => TYPICAL[Math.max(4, Math.min(9, n))]
// VPIP compared with the Balanced bot at the same mix of table sizes: 1 is the same, 1.3 is 30% looser.
// Hands saved before sizes were kept count as 6-player tables, the usual size then.
function normalVpip(s) {
  let sum = 0, split = 0
  for (const n in s.size) { const k = s.size[n].vpip[1]; sum += k * typical(+n).vpip; split += k }
  return s.vpip[1] ? (sum + Math.max(0, s.vpip[1] - split) * TYPICAL[6].vpip) / s.vpip[1] : TYPICAL[6].vpip
}
export const looseness = (s) => (statValue(s, "vpip") || 0) / normalVpip(s)

// Which of the site's player types someone plays most like, as a key of TYPES, or null with too few hands.
// VPIP, PFR and aggression decide it, because they settle soonest and say the most about a player.
// Each bot type keeps nearly the same VPIP relative to Balanced at every table size, so the cut-offs do too.
// Hands needed before anything is said about a player's tendencies: the type tag, the coach's advice and practice.
export const TAG_HANDS = 500
export function playerType(s) {
  if (s.hands < TAG_HANDS) return null
  const vpip = statValue(s, "vpip") || 0, pfr = statValue(s, "pfr") || 0, limp = statValue(s, "limp") || 0, afq = statValue(s, "afq") ?? .45, loose = looseness(s)
  if (loose < .67) return "nit"
  if (pfr < vpip * .42) return limp > .8 * normalVpip(s) ? "limper" : "station" // people limp more at smaller tables too
  if (loose > 1.3 && afq > .62) return "maniac"
  if (loose > 1.1 && afq > .53) return "lag"
  if (loose > 1.14 && afq < .35) return "station"
  if (loose < .89 && afq > .47) return "tag"
  return "balanced"
}
