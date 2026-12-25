// Official tournaments, always listed and shown first on the front page. Times are UTC. Add a line to schedule another one.
// Official tournaments award masterpoints. Add level: "special" to a line to double them.
// Give a new line the current BOTS number from src/engine/profiles.js as `bots`, and never change it on a line people have signed up for.
// Keep past ones listed until their masterpoints are recorded (npm run award).
// New ones need stack: 200, bb: 2, imps: 2. A line without bb plays with blinds of 5 and 10, and one without imps
// is scored on the first IMP scale. Don't add either to an event that has been played.
// 10 PM Eastern on Dec 24, 2026 is 03:00 UTC on Dec 25.
// Changes to tournaments that are already saved, since a saved one can't be edited. A new format needs a rev, so that
// actions from a page still on the old format aren't mixed in.
const AMENDED = { cut10practice: { format: "short", rev: "p", reveal: true, bots: 4, imps: 2, startAt: Date.UTC(2026, 11, 25, 4, 45) } }
export const amend = (t) => (t && AMENDED[t.id] ? { ...t, ...AMENDED[t.id] } : t)
export const SCHEDULED = [
  { id: "dec24-10pm", name: "Christmas Eve Duplicate NL HoldEm Tournament", format: "open", rev: "n", stack: 1000, seed: "dec24-10pm-7f3a91", startAt: Date.UTC(2026, 11, 25, 3, 0), by: "", bots: 2 },
]
