import { useEffect, useState } from "react"
import { STATS, emptyStats, addStats, statValue, userKey, playerType, typical, TAG_HANDS, RANGES, EVENT_MONTHS, within, playedAt } from "../engine/stats.js"
import { TYPES } from "../engine/profiles.js"
import { loadStats, recentPlayers } from "../store/stats.js"
import { Page, pct, ord } from "./bits.jsx"
import { mpOf, mps } from "./Masterpoints.jsx"
import { rankOf } from "../engine/masterpoints.js"
import { ratingOf } from "./Ratings.jsx"

const months = (n) => (n === 1 ? "month" : `${n} months`)
const FEW = 20 // fewer chances than this and the number is shown dimmed
const show = (s, x) => {
  const v = statValue(s, x.key)
  if (x.kind === "ratio") return s[x.key][1] ? v.toFixed(1) : s[x.key][0] ? "∞" : "–"
  return v == null ? "–" : pct(v, 0)
}
const chances = (s, x) => (x.kind === "ratio" ? `${s[x.key][0]} to ${s[x.key][1]}` : `${s[x.key][0]} of ${s[x.key][1]}`)
const few = (s, x) => (x.kind === "ratio" ? s[x.key][0] + s[x.key][1] : s[x.key][1]) < FEW

// VPIP, PFR and 3-bet for each table size, beside what the Balanced bot does there.
const BY_SIZE = [["vpip", "VPIP"], ["pfr", "PFR"], ["three", "3-bet"]]
function BySize({ s }) {
  const sizes = Object.keys(s.size).map(Number).filter((n) => s.size[n].hands).sort((a, b) => a - b), left = s.hands - sizes.reduce((a, n) => a + s.size[n].hands, 0)
  if (!sizes.length) return null
  return <section><h3>By table size</h3><table className="sizes"><thead><tr><th className="l">Players</th><th>Hands</th>{BY_SIZE.map(([k, l]) => <th key={k}>{l}</th>)}</tr></thead>
    <tbody>{sizes.map((n) => { const x = s.size[n], usual = typical(n); return <tr key={n}><td className="l">{n}</td><td>{x.hands.toLocaleString("en-US")}</td>
      {BY_SIZE.map(([k]) => { const v = statValue(x, k); return <td key={k} className={x[k][1] < FEW ? "few" : ""}><b>{v == null ? "–" : pct(v, 0)}</b><small>usual {pct(usual[k], 0)}</small></td> })}</tr> })}</tbody></table>
    <p className="note">Fewer players at the table means looser play is right. “Usual” is what the Balanced bot does at that size.{left > 0 && ` ${left.toLocaleString("en-US")} older hands were saved without a table size, so they count only in the totals.`}</p></section>
}

export default function Stats({ name, onBack }) {
  const [who, setWho] = useState(name.trim()), [typed, setTyped] = useState(name.trim()), [data, setData] = useState(null), [recent, setRecent] = useState([]), [only, setOnly] = useState("all"), [range, setRange] = useState(0)
  const user = userKey(who), rated = ratingOf(user)
  useEffect(() => { let on = true; setData(null); if (user) loadStats(user).then((d) => on && setData(d)); return () => { on = false } }, [user])
  useEffect(() => { let on = true; recentPlayers().then((r) => on && setRecent(r)); return () => { on = false } }, [])
  const look = (n) => { setTyped(n); setWho(n) }
  const all = data?.rows || [], recentRows = within(all, range, Date.now()), rows = recentRows.filter((r) => only === "all" || r.live === (only === "live")), s = rows.reduce(addStats, emptyStats())
  const total = recentRows.reduce(addStats, emptyStats()), type = TYPES[playerType(total)]
  const orbits = rows.reduce((a, r) => a + r.orbits, 0), score = rows.reduce((a, r) => a + r.pct, 0)
  return <Page wide onBack={onBack}><h2>{user ? all[0]?.name || who.trim() : "Player stats"}</h2>
    <form className="lookup" onSubmit={(e) => { e.preventDefault(); look(typed.trim()) }}>
      <label className="field">Username<input id="who" value={typed} maxLength={18} autoComplete="off" onChange={(e) => setTyped(e.target.value)} /></label><button className="b blue">Look up</button></form>
    {recent.length > 0 && <div className="pick"><span>Recent players</span>{recent.map(([k, n]) => <button key={k} className={"chip " + (k === user ? "on" : "")} aria-pressed={k === user} onClick={() => look(n)}>{n}</button>)}</div>}
    {mpOf(user) > 0 && <p className="sub">{rankOf(mpOf(user))}, {mps(mpOf(user))} masterpoints</p>}
    {rated && <p className="sub">Rating {Math.round(rated.r)}, give or take {Math.round(rated.range)}{rated.provisional ? " (provisional)" : ""}</p>}
    {user && !data && <p className="sub">Loading…</p>}
    {data && !data.shared && <p className="note">These are the games saved in this browser only. The shared stats can't be reached right now.</p>}
    {data && !all.length && <p className="sub">No hands recorded for this name yet. Stats are added after every orbit.</p>}
    {all.length > 0 && <>
      <div className="where">{type ? <><b>{type.name}</b><br />{type.how}</> : <>A player type shows after {TAG_HANDS} hands{range ? ` in the last ${months(range)}` : ""}. {TAG_HANDS - total.hands} to go.</>}</div>
      <div className="pick"><span>Played in</span>{RANGES.map((m) => <button key={m} className={"chip " + (m === range ? "on" : "")} aria-pressed={m === range} onClick={() => setRange(m)}>{m ? `Last ${months(m)}` : "All time"}</button>)}</div>
      <div className="pick"><span>Games</span>{[["all", "All"], ["live", "Live"], ["bots", "Against bots"]].map(([v, l]) => <button key={v} className={"chip " + (v === only ? "on" : "")} aria-pressed={v === only} onClick={() => setOnly(v)}>{l}</button>)}</div>
      <div className="rate"><div><b>{s.hands.toLocaleString("en-US")}</b><small>hands</small></div><div><b>{rows.length}</b><small>{rows.length === 1 ? "tournament" : "tournaments"}</small></div><div><b>{orbits ? pct(score / orbits) : "–"}</b><small>average score</small></div></div>
      {!s.hands && <p className="sub">No hands in this range.</p>}
      {s.hands > 0 && <><BySize s={s} />
      {STATS.map((g) => <section key={g.group}><h3>{g.group}</h3><dl className="stats">{g.items.map((x) => <div key={x.key} className={few(s, x) ? "few" : ""}>
        <dt>{x.name}</dt><dd><b>{show(s, x)}</b><small>{chances(s, x)}</small></dd><p>{x.how}</p></div>)}</dl></section>)}</>}
      <p className="note">In events, the type beside a player's name comes from their last {months(EVENT_MONTHS)} only. A tournament counts by the date its latest hands were played.</p>
      <p className="note">Dimmed numbers come from fewer than {FEW} chances, so they can still swing a lot. Hands where the clock or the autopilot acted for you, and hands everyone folded to you in the big blind, aren't counted.</p>
      <details><summary>Tournaments counted here</summary><ul className="same">{rows.slice(0, 30).map((r) => <li key={r.id}><span>{r.title || "Against bots"}<small>{new Date(playedAt(r)).toLocaleDateString()} · {r.hands} hands</small></span><span>{r.place ? `${ord(r.place)} of ${r.of}` : r.done ? "finished" : "not finished"}</span><span>{r.orbits ? pct(r.pct / r.orbits) : "–"}</span></li>)}</ul></details>
    </>}
    <p className="note">Stats go by username. Once a username has an account, only its owner can add to them. Without an account, two people using the same name share one set of stats.</p>
  </Page>
}
