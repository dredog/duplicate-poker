import { cutsIn } from "../engine/tournament.js"
import { statValue } from "../engine/stats.js"
import { typeName } from "../engine/profiles.js"
import { PersonTag } from "./PlayerTag.jsx"
import { pct, signed, tone, ord, onImps, lead, leadTone } from "./bits.jsx"
// The cut lines to draw: every cut already made, and the next one if there is one.
export const cutLines = (F, stage, done) => cutsIn(F).filter((c) => done || c.stage <= stage).map((c) => {
  const past = done || c.stage < stage
  return { at: c.at, text: past ? `${F.stages.length > 2 ? `Stage ${c.stage + 1} cut` : "Cut line"}: top ${c.at} went through` : `Cut line: top ${c.at} go through` }
})
// The two score columns, the one that decides places first. Results saved before IMPs were added have only matchpoints.
const SCORES = { imps: ["IMPs", "International Match Points, with the place they would give"], mp: ["MP", "Overall share of the possible matchpoints, with the place it would give"] }
const Abbr = ({ k }) => <abbr title={SCORES[k][1]}>{SCORES[k][0]}</abbr>
export const ScoreHeads = ({ main, imps = true }) => (onImps({ main }) ? <><th>{main === "pts" ? <abbr title="IMPs plus matchpoints, which decide the places">Points</abbr> : <abbr title="International Match Points, which decide the places">IMPs</abbr>}</th><th><Abbr k="mp" /></th></> : <><th>Score</th>{imps && <th><Abbr k="imps" /></th>}</>)
export function ScoreCells({ r, show, imps = true }) {
  const place = (n) => show && n > 0 && <small>{ord(n)}</small>
  if (onImps(r)) return <><td className={show ? leadTone(r) : ""}><b>{show ? signed(lead(r), 1) : "–"}</b></td><td className="imps">{show ? pct(r.pct) : "–"}{place(r.pctPlace)}</td></>
  return <><td><b>{show ? pct(r.pct) : "–"}</b></td>{imps && <td className={"imps " + (show ? tone(r.imps) : "")}>{show ? signed(r.imps, 1) : "–"}{place(r.impPlace)}</td>}</>
}
const styleText = (s) => (s?.hands ? ["vpip", "pfr"].map((k) => Math.round((statValue(s, k) || 0) * 100)).join("/") : "–")
// One line per player. `stats` adds VPIP and PFR, from eventStats(). `cuts` are drawn under the places they name. `awards` adds masterpoints, from eventAwards().
export default function Standings({ rows, me, cuts = [], reveal, caption, awards, stats }) {
  const lines = cuts.filter((c) => c.at > 0 && c.at < rows.length), first = Math.min(...lines.map((c) => c.at))
  const mp = awards?.length > 0 && Object.fromEntries(awards.map((a) => [a.id, a.mp]))
  // Results saved before IMPs were added don't have them.
  const imps = rows.some((r) => r.imps != null), cols = 4 + !!imps + !!stats + !!mp
  return <table className={"stand" + (stats ? " full-stats" : "")}>
    {caption && <caption>{caption}</caption>}
    <thead><tr><th>#</th><th className="l">Player</th><ScoreHeads main={rows[0]?.main} imps={imps} /><th>vs field</th>{stats && <th><abbr title="Hands played by choice, and hands raised before the flop, in percent">VPIP/ PFR</abbr></th>}{mp && <th><abbr title="Masterpoints earned">Master</abbr></th>}</tr></thead>
    <tbody>{rows.flatMap((r, i) => [
      <tr key={r.id} className={(r.id === me ? "me " : "") + (i >= first ? "below" : "")}>
        <td>{r.place}</td>
        <td className="l">{r.id === me ? "You" : r.name}{r.human ? <PersonTag name={r.name} /> : reveal ? <em className="tag">{typeName(r.type, r.typeName)}</em> : null}</td>
        <ScoreCells r={r} show={r.n > 0} imps={imps} />
        <td className={tone(r.diff)}>{r.n ? <>{signed(r.diff, 1)}<span className="unit"> bb</span></> : "–"}</td>{stats && <td title={`${stats[r.id]?.hands || 0} hands`}>{styleText(stats[r.id])}</td>}{mp && <td>{mp[r.id]?.toFixed(2)}</td>}
      </tr>,
      ...lines.filter((c) => c.at === i + 1).map((c) => <tr key={"cut" + c.at} className="cut"><td colSpan={cols}>{c.text}</td></tr>),
    ])}</tbody>
  </table>
}
