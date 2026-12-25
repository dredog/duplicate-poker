import { typeName } from "./profiles.js"
// The final result, kept with the tournament when it ends. Results are otherwise worked out again from the
// saved actions, so a later change to the bots or the scoring would change how old tournaments look.
export const RESULT = "result"   // stored beside the table logs
export const packResult = (res) => JSON.stringify({ v: 1, at: Date.now(), rows: res.standings.map((r) => ({ id: r.id, name: r.name, human: r.human, type: r.type, typeName: typeName(r.type), pct: r.pct, diff: r.diff, imps: r.imps, pts: r.pts, par: r.par, impPlace: r.impPlace, pctPlace: r.pctPlace, main: r.main, n: r.n, place: r.place, orbits: res.players[r.id].pct, impOrbits: res.players[r.id].impOrbits, ptOrbits: res.players[r.id].ptOrbits })) })
const resultKey = (t) => (t?.rev || "") + RESULT
export function savedResult(logs, t) { try { return JSON.parse(logs[resultKey(t)].final) } catch { return null } }
export const saveResult = (store, t, res, logs) => (t.live && res.done && !logs[resultKey(t)] ? store.act(t.id, resultKey(t), "final", packResult(res)).catch(() => {}) : undefined)
