import { useEffect, useState } from "react"
import { STATS, emptyStats, addStats, statValue, userKey, playerType, TAG_HANDS } from "../engine/stats.js"
import { TYPES } from "../engine/profiles.js"
import { loadStats, recentPlayers } from "../store/stats.js"
import { Page, pct, ord } from "./bits.jsx"
import { mpOf, mps } from "./Masterpoints.jsx"
import { rankOf } from "../engine/masterpoints.js"

const FEW = 20 // fewer chances than this and the number is shown dimmed
const show = (s, x) => {
  const v = statValue(s, x.key)
  if (x.kind === "ratio") return s[x.key][1] ? v.toFixed(1) : s[x.key][0] ? "∞" : "–"
  return v == null ? "–" : pct(v, 0)
}
const chances = (s, x) => (x.kind === "ratio" ? `${s[x.key][0]} to ${s[x.key][1]}` : `${s[x.key][0]} of ${s[x.key][1]}`)
const few = (s, x) => (x.kind === "ratio" ? s[x.key][0] + s[x.key][1] : s[x.key][1]) < FEW

export default function Stats({ name, onBack }) {
  const [who, setWho] = useState(name.trim()), [typed, setTyped] = useState(name.trim()), [data, setData] = useState(null), [recent, setRecent] = useState([]), [only, setOnly] = useState("all")
  const user = userKey(who)
  useEffect(() => { let on = true; setData(null); if (user) loadStats(user).then((d) => on && setData(d)); return () => { on = false } }, [user])
  useEffect(() => { let on = true; recentPlayers().then((r) => on && setRecent(r)); return () => { on = false } }, [])
  const look = (n) => { setTyped(n); setWho(n) }
  const all = data?.rows || [], rows = all.filter((r) => only === "all" || r.live === (only === "live")), s = rows.reduce(addStats, emptyStats())
  const total = all.reduce(addStats, emptyStats()), type = TYPES[playerType(total)]
  const orbits = rows.reduce((a, r) => a + r.orbits, 0), score = rows.reduce((a, r) => a + r.pct, 0)
  return <Page wide onBack={onBack}><h2>{user ? all[0]?.name || who.trim() : "Player stats"}</h2>
    <form className="lookup" onSubmit={(e) => { e.preventDefault(); look(typed.trim()) }}>
      <label className="field">Username<input id="who" value={typed} maxLength={18} autoComplete="off" onChange={(e) => setTyped(e.target.value)} /></label><button className="b blue">Look up</button></form>
    {recent.length > 0 && <div className="pick"><span>Recent players</span>{recent.map(([k, n]) => <button key={k} className={"chip " + (k === user ? "on" : "")} aria-pressed={k === user} onClick={() => look(n)}>{n}</button>)}</div>}
    {mpOf(user) > 0 && <p className="sub">{rankOf(mpOf(user))}, {mps(mpOf(user))} masterpoints</p>}
    {user && !data && <p className="sub">Loading…</p>}
    {data && !data.shared && <p className="note">These are the games saved in this browser only. The shared stats can't be reached right now.</p>}
    {data && !all.length && <p className="sub">No hands recorded for this name yet. Stats are added after every orbit.</p>}
    {all.length > 0 && <>
      <div className="where">{type ? <><b>{type.name}</b><br />{type.how}</> : <>Your player type shows after {TAG_HANDS} hands. {TAG_HANDS - total.hands} to go.</>}</div>
      <div className="pick"><span>Games</span>{[["all", "All"], ["live", "Live"], ["bots", "Against bots"]].map(([v, l]) => <button key={v} className={"chip " + (v === only ? "on" : "")} aria-pressed={v === only} onClick={() => setOnly(v)}>{l}</button>)}</div>
      <div className="rate"><div><b>{s.hands.toLocaleString("en-US")}</b><small>hands</small></div><div><b>{rows.length}</b><small>{rows.length === 1 ? "tournament" : "tournaments"}</small></div><div><b>{orbits ? pct(score / orbits) : "–"}</b><small>average matchpoints</small></div></div>
      {STATS.map((g) => <section key={g.group}><h3>{g.group}</h3><dl className="stats">{g.items.map((x) => <div key={x.key} className={few(s, x) ? "few" : ""}>
        <dt>{x.name}</dt><dd><b>{show(s, x)}</b><small>{chances(s, x)}</small></dd><p>{x.how}</p></div>)}</dl></section>)}
      <p className="note">Dimmed numbers come from fewer than {FEW} chances, so they can still swing a lot. Hands where the clock or the autopilot acted for you, and hands everyone folded to you in the big blind, aren't counted.</p>
      <details><summary>Tournaments counted here</summary><ul className="same">{rows.slice(0, 30).map((r) => <li key={r.id}><span>{r.title || "Against bots"}<small>{new Date(r.at).toLocaleDateString()} · {r.hands} hands</small></span><span>{r.place ? `${ord(r.place)} of ${r.of}` : r.done ? "finished" : "not finished"}</span><span>{r.orbits ? pct(r.pct / r.orbits) : "–"}</span></li>)}</ul></details>
    </>}
    <p className="note">Stats go by username. Once a username has an account, only its owner can add to them. Without an account, two people using the same name share one set of stats.</p>
  </Page>
}
