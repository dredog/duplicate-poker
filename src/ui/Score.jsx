import { useMemo } from "react"
import { bbOf, fieldAfter } from "../engine/tournament.js"
import { eventStats } from "../engine/stats.js"
import { typeName } from "../engine/profiles.js"
import { OrbitBoards } from "./Hands.jsx"
import { winOf, winWorth } from "../engine/imps.js"
import { signed, pct, mpText, tone, ord, impText, onImps, leadText, leadTone } from "./bits.jsx"
import Standings, { cutLines } from "./Standings.jsx"

// One orbit's score, the one that decides places in large print. Also used by stand-alone games.
export function OrbitScore({ s, imps }) {
  const beat = s.of === 1 ? `you ${s.beat ? "beat" : s.tied ? "tied" : "lost to"} the one other player who held your cards` : `you beat ${s.beat} of the ${s.of} other players who held your cards${s.tied ? ` and tied ${s.tied}` : ""}`
  const avg = s.missed ? "for an orbit you missed" : s.of > 1 ? "the average of your comparisons" : "from your one comparison", mp = `out of ${s.of}${s.missed ? ", for an orbit you missed" : ": " + beat}`
  if (s.pts != null) return <div className="big"><b className={leadTone(s)}>{leadText(s)}</b><span>{impText(s.imps)}, {avg}, plus {+(s.pts - s.imps).toFixed(1)} for matchpoints</span><p className="imp-line">{mpText(s)} {mp}</p></div>
  if (imps) return <div className="big"><b className={tone(s.imps)}>{impText(s.imps)}</b><span>{avg}</span><p className="imp-line">{mpText(s)} {mp}</p></div>
  return <div className="big"><b>{mpText(s)}</b><span>{mp}</span><p className={"imp-line " + tone(s.imps)}>{impText(s.imps)}{!s.missed && s.of > 1 ? ", " + avg : ""}</p></div>
}
export const OrbitCell = ({ s, imps }) => (s.pts != null ? <span className={"res pts " + leadTone(s)}>{leadText(s)}<small>{impText(s.imps)}, {mpText(s)}</small></span> : imps ? <span className={"res " + tone(s.imps)}>{impText(s.imps)}<small>{mpText(s)}</small></span> : <span className={"res " + tone(s.pct - .5)}>{mpText(s)}<small>{impText(s.imps)}</small></span>)

// After an orbit: my score, everyone's standing, who else held these cards, how each of them did, and what that is worth.
export default function Score({ all, orb, me, t, format, next, nextLabel, left, reveal }) {
  const sc = orb.score[me], seat = sc.seat, plan = orb.plan[seat], runs = orb.tables.map((x) => x.run.st)
  const rows = plan.map((id, k) => ({ id, k, name: orb.tables[k].spec.seats[seat].name, type: orb.tables[k].spec.seats[seat], chips: runs[k].chips[seat] })).sort((a, b) => b.chips - a.chips)
  const S = format.stages[orb.stage]
  const lastOrbit = orb.orbit === S.orbits - 1, nx = format.stages[orb.stage + 1], keep = nx ? nx.tables * nx.seats : 0
  const st = orb.standings, my = st.find((r) => r.id === me), through = keep && my.place <= keep, imps = onImps(my), win = winOf(t)
  const field = useMemo(() => fieldAfter(all, orb.g + 1), [all, orb.g]), stats = useMemo(() => eventStats(all, orb.g + 1), [all, orb.g])
  return <>
    <div className="over">{t.name || format.name}{format.stages.length > 1 && ` · Stage ${orb.stage + 1} of ${format.stages.length}`}</div>
    <h2>Orbit {orb.orbit + 1} of {S.orbits}</h2>
    <OrbitScore s={sc} imps={imps} />
    <div className={"where " + (lastOrbit && keep ? (through ? "in" : "gone") : "")}>
      {lastOrbit && keep ? (through ? <><b>You made the cut.</b> {ord(my.place)} of {st.length}, top {keep} go on.</> : <><b>You missed the cut.</b> {ord(my.place)} of {st.length}, top {keep} go on.</>)
        : <><b>{ord(my.place)} of {st.length}</b> with {imps ? <>{leadText(my)}, and {ord(my.pctPlace)} by matchpoints with {pct(my.pct)}</> : <>{pct(my.pct)} overall, and {ord(my.impPlace)} by IMPs with {signed(my.imps, 1)}</>}{keep ? `. Top ${keep} make the cut after orbit ${S.orbits}.` : "."}</>}
    </div>
    <h3>Full standings</h3>
    <Standings rows={field} me={me} cuts={cutLines(format, orb.stage)} reveal={reveal} stats={stats} />
    <h3>Same seat, same cards, different tables</h3>
    <ul className="same">{rows.map((r) => {
      const s = orb.score[r.id]
      return <li key={r.id} className={r.id === me ? "me" : ""}>
        <span>{r.id === me ? "You" : r.name}<small>Table {r.k + 1}{reveal && !r.type.human ? " · " + typeName(r.type.type) : ""}</small></span>
        <span className="chips">{r.chips.toLocaleString("en-US")}<small className={tone(r.chips - t.stack)}>{signed((r.chips - t.stack) / bbOf(t), 1)} bb</small></span>
        <OrbitCell s={s} imps={imps} /></li>
    })}</ul>
    <h3>Board by board, in chips</h3>
    <OrbitBoards orb={orb} me={me} reveal={reveal} left={left} />
    <button className="b green full stay" onClick={next}>{nextLabel}{left != null ? ` (${left})` : ""}</button>
    {imps ? <p className="note">Each comparison in your seat is worth up to 24 IMPs, more for a bigger lead. Their average{win > 0 && `, plus ${+winWorth(sc.of, win).toFixed(2)} for each player you beat and half that for each tie,`} is your score for the orbit, orbits add up, and the total decides places{format.stages.length > 1 && " and the cut"}. MP are matchpoints, a second score: 1 for each player in your seat you beat, ½ for each tie, shown overall as a share of the most possible. They split ties. “vs field” is big blinds won compared with the others in your seat.</p>
      : <p className="note">MP are matchpoints: 1 for each player in your seat you beat, ½ for each tie. The overall score is a percentage: your share of the possible MP in each orbit, averaged over every orbit so far. Ties are split by “vs field”: big blinds won compared with the others in your seat. IMPs are a second score, added up over every orbit; they don't change places{format.stages.length > 1 && " or the cut"}.</p>}
  </>
}
