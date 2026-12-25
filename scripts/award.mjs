// Records a finished official tournament: its masterpoints in src/awards.data.js and its places, for the ratings, in src/ratings.data.js:  npm run award -- <tournament id>
// The database can be written to by any page, so the result is worked out again from the saved actions and must
// agree with the result saved when the tournament ended. Look the list over before committing it.
import fs from "node:fs"
import { official } from "../src/schedule.js"
import { AWARDS } from "../src/awards.data.js"
import { RATED } from "../src/ratings.data.js"
import { compute } from "../src/engine/tournament.js"
import { userKey } from "../src/engine/stats.js"
import { savedResult } from "../src/engine/result.js"
import { eventAwards } from "../src/engine/masterpoints.js"
import { ratedEvent, ratings, isGuest } from "../src/engine/ratings.js"

const stop = (why) => { console.error(why); process.exit(1) }
const id = process.argv[2], listed = official(), found = listed.find((x) => x.id === id)
if (!found) stop(`Usage: npm run award -- <tournament id>. The latest official tournaments: ${listed.slice(-8).map((x) => x.id).join(", ")}`)
const awarded = AWARDS.some((e) => e.id === id), placed = RATED.some((e) => e.id === id)
if (awarded && placed) stop(`${id} is already recorded. To redo it, delete its entries in src/awards.data.js and src/ratings.data.js first.`)
try { process.loadEnvFile() } catch { /* the variables may be set already */ }
const { VITE_FIREBASE_PROJECT_ID: project, VITE_FIREBASE_API_KEY: key, FIRESTORE_EMULATOR_HOST: emu } = process.env
if (!project || !key) stop("Set VITE_FIREBASE_PROJECT_ID and VITE_FIREBASE_API_KEY, for example in .env.")

const value = (f) => ("mapValue" in f ? fields(f.mapValue.fields) : "integerValue" in f ? Number(f.integerValue) : Object.values(f)[0])
const fields = (o = {}) => Object.fromEntries(Object.entries(o).map(([k, f]) => [k, value(f)]))
async function read(path) {
  const r = await fetch(`${emu ? "http://" + emu : "https://firestore.googleapis.com"}/v1/projects/${project}/databases/(default)/documents/${path}?key=${key}&pageSize=300`)
  if (r.status === 404) return null
  if (!r.ok) stop(`The database answered ${r.status} for ${path}.`)
  return r.json()
}
const all = async (path) => Object.fromEntries(((await read(path))?.documents || []).map((d) => [d.name.split("/").pop(), fields(d.fields)]))

const t = { ...found, official: true, live: true }
const [slots, raw] = await Promise.all([all(`tourneys/${id}/slots`), all(`tourneys/${id}/logs`)])
const logs = Object.fromEntries(Object.entries(raw).map(([k, d]) => [k, d.acts || {}]))
if (Date.now() < t.startAt || !Object.keys(slots).length) stop("This tournament hasn't been played.")
const res = compute(t, slots, logs)
if (!res.done) stop("This tournament isn't finished.")
const kept = savedResult(logs, t), order = (rows) => rows.map((r) => r.id).join()
if (kept && order(kept.rows) !== order(res.standings)) stop("The saved result and the saved actions disagree, so nothing was recorded. Either one was tampered with, or the bots or scoring changed since it was played.")
if (!kept) console.log("Note: no result was saved when it ended, so there was nothing to compare with.")

const { people, rows } = eventAwards(t, slots, res)
const rated = ratedEvent(t, slots, res), uidOf = Object.fromEntries(Object.values(slots).map((s) => [userKey(s.name), s.uid]))
for (const r of [...rows, ...rated.rows.filter((x) => x.user && !isGuest(x.user)).map((x) => ({ ...x, uid: uidOf[x.user] }))]) {
  const owner = await read(`names/${encodeURIComponent(r.user)}`)
  if (fields(owner?.fields).uid !== r.uid) stop(`${r.name} (place ${r.place}) played under a username their account doesn't own. Nothing was recorded.`)
}
const entry = { id, name: t.name, at: t.startAt, of: res.standings.length, people, rows: rows.map(({ user, name, place, mp }) => ({ user, name, place, mp })) }
const save = (path, name, list) => {
  const file = new URL(path, import.meta.url), head = fs.readFileSync(file, "utf8").split("export const")[0]
  fs.writeFileSync(file, head + `export const ${name} = [\n` + list.map((e) => "  " + JSON.stringify(e) + ",\n").join("") + "]\n")
}
if (!awarded) save("../src/awards.data.js", "AWARDS", [...AWARDS, entry])
if (!placed) save("../src/ratings.data.js", "RATED", [...RATED, rated])
console.log(`${t.name}: ${people} of ${entry.of} players weren't bots.`)
for (const r of rows) console.log(`  ${r.place}. ${r.name}  ${r.mp.toFixed(2)}`)
if (!rows.length) console.log("  Nobody with an account finished in a paid place.")
for (const p of ratings([...RATED.filter((e) => e.id !== id), rated])) { const x = p.log.find((l) => l.id === id); if (x) console.log(`  ${p.name}${p.guest ? ` (no account, ${p.user})` : ""}: rating ${Math.round(x.from)} to ${Math.round(x.to)}`) }
