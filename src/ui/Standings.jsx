import { typeName } from "../engine/profiles.js"
import { PersonTag } from "./PlayerTag.jsx"
import { pct, signed, tone } from "./bits.jsx"
// One line per player. `keep` draws the cut line under that place. `awards` adds masterpoints, from eventAwards().
export default function Standings({ rows, me, keep, reveal, caption, awards }) {
  const line = keep > 0 && rows.length > keep, mp = awards?.length > 0 && Object.fromEntries(awards.map((a) => [a.id, a.mp]))
  return <table className="stand">
    {caption && <caption>{caption}</caption>}
    <thead><tr><th>#</th><th className="l">Player</th><th>Score</th><th>vs field</th>{mp && <th><abbr title="Masterpoints">MP</abbr></th>}</tr></thead>
    <tbody>{rows.flatMap((r, i) => [
      <tr key={r.id} className={(r.id === me ? "me " : "") + (line && i >= keep ? "below" : "")}>
        <td>{r.place}</td>
        <td className="l">{r.id === me ? "You" : r.name}{r.human ? <PersonTag name={r.name} /> : reveal ? <em className="tag">{r.typeName || typeName(r.type)}</em> : null}</td>
        <td><b>{r.n ? pct(r.pct) : "–"}</b></td>
        <td className={tone(r.diff)}>{r.n ? signed(r.diff, 1) + " bb" : "–"}</td>{mp && <td>{mp[r.id]?.toFixed(2)}</td>}
      </tr>,
      line && i === keep - 1 ? <tr key="cut" className="cut"><td colSpan={mp ? 5 : 4}>Cut line: top {keep} go through</td></tr> : null,
    ])}</tbody>
  </table>
}
