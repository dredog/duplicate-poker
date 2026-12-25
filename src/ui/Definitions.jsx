import { useState } from "react"
import { TYPES } from "../engine/profiles.js"
import { CHARTS2 as CHARTS } from "../engine/charts.tournament.js"
import { LATE } from "../engine/tournament.js"
import { IMP_OVER, IMP_TOP, MISSED_IMPS } from "../engine/imps.js"
import { Page, pct, impText } from "./bits.jsx"
const R = "AKQJT98765432", SEATS = ["UTG+1", "LJ", "HJ", "CO", "BTN", "SB", "BB"]
const name = (i) => { const a = Math.floor(i / 13), b = i % 13; return a === b ? R[a] + R[a] : b > a ? R[a] + R[b] + "s" : R[b] + R[a] + "o" }
const freq = (c) => (c.charCodeAt(0) - 65) * 5

function Charts() {
  const [d, setD] = useState("100"), [seat, setSeat] = useState("CO"), [vs, setVs] = useState("")
  // Every spot that has a chart at this depth and seat: first in, against a raise, against a small blind call.
  const spots = [["", "First in", `${d}|open|${seat}`], ...SEATS.slice(0, SEATS.indexOf(seat)).map((o) => [o, "vs " + o, `${d}|vsopen|${seat}|${o}`]), ["limp", "vs SB limp", `${d}|vslimp|${seat}|SB`]].filter((x) => CHARTS[x[2]])
  const [op, , key] = spots.find((x) => x[0] === vs) || (seat === "BB" && spots.find((x) => x[0] === "BTN")) || spots[0], c = CHARTS[key]
  const Pick = ({ label, all, val, set }) => <div className="pick"><span>{label}</span>{all.map(([v, l]) => <button key={v} className={"chip " + (v === val ? "on" : "")} aria-pressed={v === val} onClick={() => set(v)}>{l}</button>)}</div>
  return <>
    <Pick label="Stack" val={d} set={setD} all={[["100", "100 bb"], ["40", "40 bb"], ["20", "20 bb"], ["10", "10 bb"]]} />
    <Pick label="Your seat" val={seat} set={setSeat} all={SEATS.map((s) => [s, s])} />
    <Pick label="Spot" val={op} set={setVs} all={spots} />
    <div className="grid13" role="img" aria-label="Starting hand chart">{Array.from({ length: 169 }, (_, i) => { const r = freq(c[0][i]), k = freq(c[1][i]); return <span key={i} title={`${name(i)}: raise ${r}%, ${op === "limp" ? "check" : "call"} ${k}%, fold ${100 - r - k}%`} style={{ background: `linear-gradient(90deg,#b8442f 0 ${r}%,#2b7a4b ${r}% ${r + k}%,#262a35 ${r + k}%)` }}>{name(i)}</span> })}</div>
    <p className="key"><i style={{ background: "#b8442f" }} />{op && op !== "limp" ? "3-bet" : d === "10" ? "All in" : "Raise"}<i style={{ background: "#2b7a4b" }} />{op === "limp" ? "Check" : "Call"}<i style={{ background: "#262a35" }} />Fold</p>
    <p className="note">These are the Luckless Poker charts, with ante, checked against published tournament charts. The 10 bb charts are from PokerCoaching, except how the small blind splits its hands between all in and calling. That split, the wider big blind calls against the small blind at 40 bb and the raises against a small blind limp are ours, set to match how often solvers do it. The bots read them before the flop and adjust for limpers, callers and bigger raises.</p>
  </>
}
const LEADS = [...IMP_OVER.map((x) => `over ${x} bb`), `${IMP_TOP} bb or more`], HALF = LEADS.length / 2
const ImpTable = () => <table className="imp-table"><thead><tr><th className="l">Ahead by</th><th>IMPs</th><th className="l">Ahead by</th><th>IMPs</th></tr></thead>
  <tbody>{Array.from({ length: HALF }, (_, i) => <tr key={i}>{[i + 1, i + 1 + HALF].map((n) => [<td key={n} className="l">{LEADS[n - 1]}</td>, <td key={n + "i"}><b>{n}</b></td>])}</tr>)}</tbody>
  <caption>Behind by the same amount loses as many. {IMP_OVER[0]} bb or less is 0, and {LEADS.length} IMPs is the most one comparison can be worth. Older events keep an earlier 16-step scale.</caption></table>
const D = ({ t, children, open }) => <details open={open}><summary>{t}</summary><div>{children}</div></details>
export default function Definitions({ onBack }) {
  return <Page wide onBack={onBack}><h2>How it works</h2>
    <D t="Duplicate poker" open><p>Every table is dealt the same boards. The player in seat 3 at table 1 holds the same cards as the players in seat 3 at tables 2 and 3. You are scored only against them, so good cards alone earn nothing.</p></D>
    <D t="Orbits, stages and the cut" open><p>An orbit is one board per seat, so everyone has the button once. Stacks start equal and carry from board to board inside the orbit, then reset. Losing your stack puts you out for that orbit only.</p><p>After each orbit you move to a new seat and mostly new opponents. A stage is a set number of orbits. In formats with a cut, the top scores then go through to a smaller stage. Without one, everyone plays to the end. The number of boards is fixed before you start, and every table in a stage has the same number of players.</p><p>People are spread over the tables so that they hold the same seat, and the same cards, as each other as often as possible. Bots take the other seats.</p></D>
    <D t="Scoring: IMPs" open><p>At the end of an orbit your stack is compared with each of the other players who sat in your seat. Each difference becomes International Match Points (IMPs), as in bridge team events, on a scale made for poker stacks. The average of your comparisons is your score for the orbit. Orbits add up, earlier stages included, and the highest total wins. 0 is an average score.</p><p>IMPs count how much you were ahead by, but the steps get wider as the lead grows, so the first few big blinds matter most.</p><ImpTable /></D>
    <D t="Matchpoints" open><p>Matchpoints (MP) are a second score. They ask only whether you finished ahead: 1 MP for each player in your seat you beat, ½ for each tie. With three tables, the most you can earn in an orbit is 2 MP. Overall they are shown as a percentage: your share of the possible MP in each orbit, averaged over all your orbits.</p><p>Matchpoints split ties in IMPs. If those are level too, <b>vs field</b> does: your big blinds won minus the average of the others in your seat.</p><p className="note">Older tournaments and games were decided by matchpoints, and their results stay that way.</p></D>
    <D t="Late entry and stepping away"><p>You can join until orbit {LATE.lastOrbit} is over. You take over a bot's seat at the next orbit break and score {impText(MISSED_IMPS, 0)} and {pct(LATE.missedPct, 0)} of the possible MP for each orbit you missed.</p><p>In a live game you have 30 seconds to act. Run out once and you check or fold. Run out twice in an orbit and a stand-in bot, weaker than Balanced, takes over. The others at your table are told. Press “I'm back next orbit” to play again from the next orbit.</p></D>
    <D t="Player types">{Object.values(TYPES).map((p) => <p key={p.name}><b>{p.name}.</b> {p.how} <i>{p.beat}</i></p>)}<p className="note">A bot's choices depend only on the deal, its type and the betting so far, so the same betting gets the same answer at every table. Types are drawn at random. About half are Balanced, then Calling Station, Nit, Maniac and Loose Aggressive are the most common.</p></D>
    <D t="The charts"><Charts /></D>
    <D t="Words and seat names"><p><b>Big blind (bb).</b> The unit for bets and stacks. Blinds are 1 and 2, the big blind also pays an ante of 2, and a full stack is 200 chips, or 100 bb.</p><p><b>Seats.</b> BTN is the button. SB and BB are the blinds. Counting back from the button: CO cutoff, HJ hijack, LJ lojack, UTG+1.</p><p><b>Board.</b> One deal, the same at every table.</p><p><b>Open.</b> The first raise before the flop. <b>Limp.</b> Just calling the big blind first in. <b>3-bet.</b> Re-raising the open.</p><p><b>Pot odds.</b> What a call costs against what it can win. <b>Equity.</b> Your share of the pot if the rest of the cards were dealt with no more betting.</p></D>
  </Page>
}
