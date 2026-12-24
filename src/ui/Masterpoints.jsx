import { useEffect, useState } from "react"
import { AWARDS } from "../awards.data.js"
import { MP, RANKS, LEVELS, scale, totals, rankOf } from "../engine/masterpoints.js"
import { FORMATS } from "../engine/tournament.js"
import { userKey } from "../engine/stats.js"
import { waitingAwards } from "../store/masterpoints.js"
import { Page, ord, pct } from "./bits.jsx"

export const mps = (x) => x.toFixed(2)
const everyone = totals(AWARDS)
export const mpOf = (name) => everyone.find((p) => p.user === userKey(name || ""))?.mp || 0

export default function Masterpoints({ store, acct, onAccount, onBack }) {
  const [waiting, setWaiting] = useState([])
  useEffect(() => { let on = true; waitingAwards(store).then((w) => on && setWaiting(w), () => {}); return () => { on = false } }, [store])
  const me = userKey(acct?.name || ""), mine = mpOf(me), next = RANKS.find(([n]) => n > mine), F = FORMATS.standard
  const soon = waiting.flatMap((e) => e.rows).filter((r) => r.user === me).reduce((a, r) => a + r.mp, 0)
  const events = [...waiting.map((e) => ({ ...e, waiting: true })), ...AWARDS].sort((a, b) => b.at - a.at)
  return <Page wide onBack={onBack}><h2>Masterpoints</h2>
    {acct?.name ? <div className="big"><b>{mps(mine)}</b><span>{rankOf(mine)}{next ? `. ${mps(next[0] - mine)} more to ${next[1]}` : ""}{soon ? `. ${mps(soon)} waiting to be confirmed` : ""}</span></div>
      : <p className="sub">Masterpoints go to players with an account. {onAccount && <button className="link inline" onClick={onAccount}>Sign in or create one</button>}</p>}
    {everyone.length > 0 && <table className="stand"><caption>All players</caption><thead><tr><th>#</th><th className="l">Player</th><th className="l">Rank</th><th>Wins</th><th>Total</th></tr></thead>
      <tbody>{everyone.map((p) => <tr key={p.user} className={p.user === me ? "me" : ""}><td>{1 + everyone.filter((q) => q.mp > p.mp).length}</td><td className="l">{p.name}</td><td className="l">{rankOf(p.mp)}</td><td>{p.wins}</td><td><b>{mps(p.mp)}</b></td></tr>)}</tbody></table>}
    {events.map((e) => <details key={e.id} open={e === events[0]}><summary>{e.name}</summary>
      {e.waiting && <p className="note">Not confirmed yet. These are added to the totals once the result has been checked.</p>}
      {e.rows.length ? <ul className="same">{e.rows.map((r) => <li key={r.user}><span>{r.name}</span><span>{ord(r.place)} of {e.of}</span><span>{mps(r.mp)}</span></li>)}</ul> : <p>No player with an account finished in a paid place.</p>}</details>)}
    {!events.length && <p className="sub">None awarded yet. The next official tournament is the first chance to earn some.</p>}
    <h3>How they are awarded</h3>
    <p className="note">Official tournaments award masterpoints much as a bridge club does. First place earns {mps(MP.perTable)} for every four players, up to {mps(MP.max)}, and {LEVELS.special === 2 ? "double" : `${LEVELS.special} times that`} in special events. The top {pct(MP.depth, 0)} of the field are paid.</p>
    <p className="note">Bots never earn masterpoints, but they do hold their places. A bot, or a player without an account, adds a quarter as much to an event's value as a player with an account. You must also play at least half of your orbits yourself.</p>
    <div className="scroll"><table><thead><tr><th className="l">{F.size}-player event</th>{scale(F.size, 1).map((_, i) => <th key={i}>{ord(i + 1)}</th>)}</tr></thead>
      <tbody>{[2, 6, 12, F.size].map((n) => <tr key={n}><td className="l">{n} with accounts</td>{scale(F.size, n).map((x, i) => <td key={i}>{mps(x)}</td>)}</tr>)}</tbody></table></div>
    <p className="note">Tournaments set up by players, stand-alone games and games against bots don't award any.</p>
    <h3>Ranks</h3>
    <ul className="same">{RANKS.map(([n, name]) => <li key={name}><span>{name}</span><span /><span>{n}</span></li>)}</ul>
  </Page>
}
