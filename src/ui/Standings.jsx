import { TYPES } from "../engine/profiles.js"
import { PersonTag } from "./PlayerTag.jsx"
import { pct, signed, tone } from "./bits.jsx"
// One line per player. `keep` draws the cut line under that place.
export default function Standings({ rows, me, keep, reveal, caption }) {
  const line = keep > 0 && rows.length > keep
  return <table className="stand">
    {caption && <caption>{caption}</caption>}
    <thead><tr><th>#</th><th className="l">Player</th><th>Score</th><th>vs field</th></tr></thead>
    <tbody>{rows.flatMap((r, i) => [
      <tr key={r.id} className={(r.id === me ? "me " : "") + (line && i >= keep ? "below" : "")}>
        <td>{r.place}</td>
        <td className="l">{r.id === me ? "You" : r.name}{r.human ? <PersonTag name={r.name} /> : reveal ? <em className="tag">{r.typeName || TYPES[r.type]?.name || r.type}</em> : null}</td>
        <td><b>{r.n ? pct(r.pct) : "–"}</b></td>
        <td className={tone(r.diff)}>{r.n ? signed(r.diff, 1) + " bb" : "–"}</td>
      </tr>,
      line && i === keep - 1 ? <tr key="cut" className="cut"><td colSpan="4">Cut line: top {keep} go through</td></tr> : null,
    ])}</tbody>
  </table>
}
