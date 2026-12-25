// Official tournaments, always listed and shown first on the front page. Times are UTC. Add a line to schedule another one.
// Official tournaments award masterpoints. Add level: "special" to a line to double them.
// Give a new line the current BOTS number from src/engine/profiles.js as `bots`, and never change it on a line people have signed up for.
// Keep past ones listed until their masterpoints are recorded (npm run award).
// New ones need stack: 200, bb: 2, imps: 2, win: 1. A line without bb plays with blinds of 5 and 10, and one without imps
// is scored on the first IMP scale. Without win, matchpoints add nothing to the IMPs. Don't add any of them to an event that has been played.
// 10 PM Eastern on Dec 24, 2026 is 03:00 UTC on Dec 25.
// Changes to tournaments that are already saved, since a saved one can't be edited. A new format needs a rev, so that
// actions from a page still on the old format aren't mixed in.
const AMENDED = { cut10practice: { format: "short", rev: "q", reveal: true, bots: 4, imps: 2, startAt: Date.UTC(2026, 11, 25, 5, 30) } }
export const amend = (t) => (t && AMENDED[t.id] ? { ...t, ...AMENDED[t.id] } : t)
export const SCHEDULED = [
  { id: "dec24-10pm", name: "Christmas Eve Duplicate NL HoldEm Tournament", format: "open", rev: "n", stack: 1000, seed: "dec24-10pm-7f3a91", startAt: Date.UTC(2026, 11, 25, 3, 0), by: "", bots: 2 },
  { id: "dec25-1015am", name: "Christmas Day Duplicate", format: "cut12", rev: "b", stack: 200, bb: 2, imps: 2, win: 1, bots: 6, seed: "dec25-1015am-b83e5d", startAt: Date.UTC(2026, 11, 25, 15, 35), by: "" },
]

// The daily tournament, at 10 PM Eastern. It runs only if somebody signs up, and closes if nobody has half an hour after the start.
// To change it, add a line that starts on a later day. A line that has been played must stay as it is.
const DAILY = [
  { from: "2026-12-25", name: "Daily 10 PM Duplicate", format: "cut12", rev: "f", stack: 200, bb: 2, imps: 2, win: 1, bots: 6 },
]
const DAY = 864e5, HOUR = 36e5, dayOf = (ms) => new Date(ms).toISOString().slice(0, 10)
const eastern = new Intl.DateTimeFormat("en-US", { timeZone: "America/New_York", hour: "numeric", hourCycle: "h23" })
// 10 PM Eastern is 02:00 UTC the next day in summer and 03:00 in winter.
const tenPm = (day) => { const t = Date.parse(day) + DAY + 2 * HOUR; return +eastern.format(t) === 22 ? t : t + HOUR }
export const isDaily = (t) => t.id.startsWith("daily-")
export const dailyOn = (day) => {
  const plan = DAILY.findLast((x) => x.from <= day); if (!plan) return null
  const { from, ...set } = plan, startAt = tenPm(day)
  return { ...set, id: "daily-" + day, seed: `daily-${day}-c41e07`, by: "", startAt, closes: startAt + HOUR / 2 }
}
// Every official tournament up to the next daily one. `days`: how many days back to list the daily ones.
export function official(now = Date.now(), days = Infinity) {
  const out = []
  for (let d = Math.max(Date.parse(DAILY[0].from), Date.parse(dayOf(now)) - days * DAY); ; d += DAY) { const t = dailyOn(dayOf(d)); out.push(t); if (t.startAt > now) break }
  return [...SCHEDULED, ...out]
}
