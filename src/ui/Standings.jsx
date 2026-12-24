import { cutsIn } from "../engine/tournament.js"
import { typeName } from "../engine/profiles.js"
import { PersonTag } from "./PlayerTag.jsx"
import { pct, signed, tone, ord } from "./bits.jsx"
// The cut lines to draw: every cut already made, and the next one if there is one.
export const cutLines = (F, stage, done) => cutsIn(F).filter((c) => done || c.stage <= stage).map((c) => {
  const past = done || c.stage < stage
  return { at: c.at, text: past ? `${F.stages.length > 2 ? `Stage ${c.stage + 1} cut` : "Cut line"}: top ${c.at} went through` : `Cut line: top ${c.at} go through` }
})
export const Imps = ({ r, show }) => <td className={"imps " + (show ? tone(r.imps) : "")}>{show ? signed(r.imps, 1) : "–"}{show && r.impPlace > 0 && <small>{ord(r.impPlace)}</small>}</td>
// One line per player. `cuts` are drawn under the places they name. `awards` adds masterpoints, from eventAwards().
export default function Standings({ rows, me, cuts = [], reveal, caption, awards }) {
  const lines = cuts.filter((c) => c.at > 0 && c.at < rows.length), first = Math.min(...lines.map((c) => c.at))
  const mp = awards?.length > 0 && Object.fromEntries(awards.map((a) => [a.id, a.mp]))
  // Results saved before IMPs were added don't have them.
  const imps = rows.some((r) => r.imps != null), cols = 4 + !!imps + !!mp
  return <table className="stand">
    {caption && <caption>{caption}</caption>}
    <thead><tr><th>#</th><th className="l">Player</th><th>Score</th>{imps && <th><abbr title="International Match Points, with the place they would give">IMPs</abbr></th>}<th>vs field</th>{mp && <th><abbr title="Masterpoints earned">Master</abbr></th>}</tr></thead>
    <tbody>{rows.flatMap((r, i) => [
      <tr key={r.id} className={(r.id === me ? "me " : "") + (i >= first ? "below" : "")}>
        <td>{r.place}</td>
        <td className="l">{r.id === me ? "You" : r.name}{r.human ? <PersonTag name={r.name} /> : reveal ? <em className="tag">{r.typeName || typeName(r.type)}</em> : null}</td>
        <td><b>{r.n ? pct(r.pct) : "–"}</b></td>
        {imps && <Imps r={r} show={r.n > 0} />}
        <td className={tone(r.diff)}>{r.n ? signed(r.diff, 1) + " bb" : "–"}</td>{mp && <td>{mp[r.id]?.toFixed(2)}</td>}
      </tr>,
      ...lines.filter((c) => c.at === i + 1).map((c) => <tr key={"cut" + c.at} className="cut"><td colSpan={cols}>{c.text}</td></tr>),
    ])}</tbody>
  </table>
}
