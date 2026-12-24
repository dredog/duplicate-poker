import { seatName } from "../engine/orbit.js"
import { typeName } from "../engine/profiles.js"
import { toImps } from "../engine/imps.js"
import { BB } from "../engine/tournament.js"
import { MiniCards, signed, pct, tone, ord, impText } from "./bits.jsx"
import Standings, { cutLines } from "./Standings.jsx"

// After an orbit: who else held these cards, how each of them did, and what that is worth.
export default function Score({ orb, me, t, format, next, nextLabel, left, reveal }) {
  const sc = orb.score[me], seat = sc.seat, plan = orb.plan[seat], res = orb.tables.map((x) => x.run.st)
  const rows = plan.map((id, k) => ({ id, k, name: orb.tables[k].spec.seats[seat].name, type: orb.tables[k].spec.seats[seat], chips: res[k].chips[seat] })).sort((a, b) => b.chips - a.chips)
  const mine = rows.find((r) => r.id === me), others = rows.filter((r) => r.id !== me), S = format.stages[orb.stage]
  const lastOrbit = orb.orbit === S.orbits - 1, nx = format.stages[orb.stage + 1], keep = nx ? nx.tables * nx.seats : 0
  const st = orb.standings, my = st.find((r) => r.id === me), through = keep && my.place <= keep
  const order = [me, ...others.map((o) => o.id)]
  return <>
    <div className="over">{t.name || format.name} · Stage {orb.stage + 1} of {format.stages.length}</div>
    <h2>Orbit {orb.orbit + 1} of {S.orbits}</h2>
    <div className="big"><b>{pct(sc.pct)}</b><span>{sc.missed ? "for an orbit you missed" : <>matchpoints: you beat {sc.beat} of the {sc.of} other {sc.of === 1 ? "player" : "players"} who held your cards{sc.tied ? ` and tied ${sc.tied}` : ""}</>}</span><p className={"imp-line " + tone(sc.imps)}>{impText(sc.imps)}{!sc.missed && sc.of > 1 ? ", the average of your comparisons" : ""}</p></div>
    <h3>Same seat, same cards, different tables</h3>
    <ul className="same">{rows.map((r) => {
      const d = mine.chips - r.chips
      return <li key={r.id} className={r.id === me ? "me" : ""}>
        <span>{r.id === me ? "You" : r.name}<small>Table {r.k + 1}{reveal && !r.type.human ? " · " + typeName(r.type.type) : ""}</small></span>
        <span className="chips">{r.chips.toLocaleString("en-US")}<small className={tone(r.chips - t.stack)}>{signed((r.chips - t.stack) / 10, 1)} bb</small></span>
        <span className={"res " + (r.id === me ? "" : tone(d))}>{r.id === me ? "" : d > 0 ? "1 pt" : d === 0 ? "½ pt" : "0 pts"}{r.id !== me && <small>{impText(toImps(d / BB), 0)}</small>}</span></li>
    })}</ul>
    <h3>Board by board, in chips</h3>
    <div className="scroll"><table className="boards"><thead><tr><th>Your cards</th><th>Seat</th>{order.map((id) => <th key={id}>{id === me ? "You" : rows.find((r) => r.id === id).name}</th>)}</tr></thead>
      <tbody>{res[0].results.map((h, i) => <tr key={i}><td><MiniCards cs={h.hole[seat]} /></td><td>{seatName((seat - h.btn + S.seats) % S.seats, S.seats)}</td>
        {order.map((id) => { const x = res[plan.indexOf(id)].results[i]; return <td key={id} className={tone(x.net[seat])}>{x.start[seat] <= 0 ? "out" : signed(x.net[seat])}</td> })}</tr>)}</tbody></table></div>
    <div className={"where " + (lastOrbit && keep ? (through ? "in" : "gone") : "")}>
      {lastOrbit && keep ? (through ? <><b>You made the cut.</b> {ord(my.place)} of {st.length}, top {keep} go on.</> : <><b>You missed the cut.</b> {ord(my.place)} of {st.length}, top {keep} go on.</>)
        : <><b>{ord(my.place)} of {st.length}</b> with an average of {pct(my.pct)}, and {ord(my.impPlace)} by IMPs with {signed(my.imps, 1)}{keep ? `. Top ${keep} make the cut after orbit ${S.orbits}.` : "."}</>}
    </div>
    <button className="b green full" onClick={next}>{nextLabel}{left != null ? ` (${left})` : ""}</button>
    <details open={lastOrbit}><summary>Full standings</summary><Standings rows={st} me={me} cuts={cutLines(format, orb.stage)} reveal={reveal} /></details>
    <p className="note">Score is the average of your matchpoint percentages over every orbit so far. Ties are split by “vs field”: big blinds won compared with the others in your seat. IMPs are a second score, added up over every orbit; they don't change places or the cut.</p>
  </>
}
