import { typeName } from "./profiles.js"
// The final result, kept with the tournament when it ends. Results are otherwise worked out again from the
// saved actions, so a later change to the bots or the scoring would change how old tournaments look.
export const RESULT = "result"   // stored beside the table logs
export const packResult = (res) => JSON.stringify({ v: 1, at: Date.now(), rows: res.standings.map((r) => ({ id: r.id, name: r.name, human: r.human, type: r.type, typeName: typeName(r.type), pct: r.pct, diff: r.diff, imps: r.imps, impPlace: r.impPlace, n: r.n, place: r.place, orbits: res.players[r.id].pct })) })
export function savedResult(logs) { try { return JSON.parse(logs[RESULT].final) } catch { return null } }
export const saveResult = (store, t, res, logs) => (t.live && res.done && !logs[RESULT] ? store.act(t.id, RESULT, "final", packResult(res)).catch(() => {}) : undefined)
