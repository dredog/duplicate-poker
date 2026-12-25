import { useEffect, useMemo, useState } from "react"
import { compute, wholeField, FORMATS, orbitsIn, boardsIn, maxMps } from "../engine/tournament.js"
import { savedResult } from "../engine/result.js"
import { official } from "../schedule.js"
import { once } from "../store/index.js"
import Standings, { cutLines } from "./Standings.jsx"
import { Page, clockTime, mpNum, onImps, tone, signed } from "./bits.jsx"

// There are no logins yet, so this only keeps the page out of the way. The password ships with the site.
const PASSWORD = "admin"
let unlocked = false

function look(t, data) {
  const people = Object.values(data.slots).sort((a, b) => a.at - b.at), moves = Object.keys(data.logs).some((k) => Object.keys(data.logs[k]).length)
  const base = { people, state: "", rows: null }
  if (t.startAt > Date.now()) return { ...base, state: "Not started" }
  const kept = savedResult(data.logs, t)
  if (kept) return { ...base, state: "Finished", at: kept.at, rows: kept.rows, done: true }
  if (!people.length) return { ...base, state: "Nobody joined" }
  const r = compute(t, data.slots, data.logs)
  const rows = wholeField(r).map((x) => ({ ...x, orbits: r.players[x.id].pct, impOrbits: r.players[x.id].impOrbits, ptOrbits: r.players[x.id].ptOrbits }))
  if (r.done) return { ...base, state: "Finished", rows, done: true }
  const wait = [...new Set(r.current.tables.map((x) => x.run.waiting?.name).filter(Boolean))]
  return { ...base, state: moves ? `Orbit ${r.g + 1} of ${orbitsIn(FORMATS[t.format])}` : "No moves yet", rows: r.g ? rows : null, stage: r.stage, wait }
}

export default function Admin({ store, onBack }) {
  const [ok, setOk] = useState(unlocked), [pw, setPw] = useState(""), [bad, setBad] = useState(false)
  if (ok) return <Events store={store} onBack={onBack} />
  return <Page onBack={onBack}><h2>Admin</h2>
    <form onSubmit={(e) => { e.preventDefault(); if (pw === PASSWORD) { unlocked = true; setOk(true) } else setBad(true) }}>
      <label className="field">Password<input type="password" value={pw} autoFocus autoComplete="off" onChange={(e) => { setPw(e.target.value); setBad(false) }} /></label>
      {bad && <p className="bad" role="alert">That isn't the password.</p>}
      <button className="b green full">Open</button>
    </form></Page>
}

function Events({ store, onBack }) {
  const [listed, setListed] = useState(null), [info, setInfo] = useState({}), [err, setErr] = useState(""), [round, setRound] = useState(0)
  useEffect(() => store?.list(setListed, () => setErr("The tournament list can't be read right now."), 200), [store])
  const all = useMemo(() => (listed ? [...official(Date.now(), 30), ...listed.filter((t) => !official(Date.now(), 30).some((s) => s.id === t.id))].filter((t) => FORMATS[t.format]).sort((a, b) => b.startAt - a.startAt) : []), [listed])
  useEffect(() => {
    let on = true
    ;(async () => {
      for (const t of all) {
        if (!on) return
        const x = await once(store, t.id).then((d) => look(t, d)).catch(() => ({ people: [], state: "Couldn't be read" }))
        if (on) setInfo((o) => ({ ...o, [t.id]: x }))
      }
    })()
    return () => { on = false }
  }, [all, store, round])
  return <Page wide onBack={onBack}><h2>All tournaments</h2>
    {err ? <p className="bad" role="alert">{err}</p> : !listed ? <p className="sub">Loading…</p> : <p className="sub">{all.length} {all.length === 1 ? "tournament" : "tournaments"}, newest first. <button className="link inline" onClick={() => setRound((n) => n + 1)}>Refresh</button></p>}
    {all.map((t) => <Event key={t.id} t={t} x={info[t.id]} />)}
  </Page>
}

function Event({ t, x }) {
  const F = FORMATS[t.format], people = x?.people || [], human = x?.rows?.filter((r) => r.human && r.orbits?.length) || [], win = x?.done && x.rows[0]
  return <details className="admin"><summary><span><b>{t.name}</b><small>{clockTime(t.startAt)} · {F.name}, {boardsIn(F)} boards{t.by ? ` · set up by ${t.by}` : ""}</small></span>
    <span className="go">{x ? x.state : "…"}<small>{win ? `won by ${win.name}` : `${people.length} ${people.length === 1 ? "player" : "players"}`}</small></span></summary>
    {people.length > 0 && <p><b>Players:</b> {people.map((p) => p.name + (p.from ? ` (joined in orbit ${p.from + 1})` : "")).join(", ")}</p>}
    {x?.wait?.length > 0 && <p>Waiting for {x.wait.join(" and ")} to act.</p>}
    {human.length > 0 && <><h3>{human[0].ptOrbits ? "Points" : onImps(human[0]) ? "IMPs" : "Matchpoints (MP)"} in each orbit</h3>{!onImps(human[0]) && <p>The most possible is {F.stages.length > 1 ? F.stages.map((s, i) => `${s.tables - 1} in stage ${i + 1}`).join(", ") : F.stages[0].tables - 1}.</p>}<div className="scroll"><table className="boards"><thead><tr><th>Player</th>{Array.from({ length: orbitsIn(F) }, (_, i) => <th key={i}>{i + 1}</th>)}</tr></thead>
      <tbody>{human.map((r) => <tr key={r.id}><td>{r.name}</td>{Array.from({ length: orbitsIn(F) }, (_, i) => onImps(r) ? <td key={i} className={r.ptOrbits ? "" : tone(r.impOrbits[i])}>{r.impOrbits[i] == null ? "–" : signed((r.ptOrbits || r.impOrbits)[i], 1)}</td> : <td key={i} className={r.orbits[i] > .5 ? "up" : r.orbits[i] < .5 ? "dn" : ""}>{r.orbits[i] == null ? "–" : mpNum({ pct: r.orbits[i], of: maxMps(F)[i] })}</td>)}</tr>)}</tbody></table></div></>}
    {x?.rows ? <Standings rows={x.rows} reveal={x.done} cuts={cutLines(F, x.stage, x.done)} caption={x.done ? "Final standings" : "Standings so far"} /> : x && !people.length ? <p>{t.startAt > Date.now() ? "No players signed up yet." : "No players signed up."}</p> : null}
  </details>
}
