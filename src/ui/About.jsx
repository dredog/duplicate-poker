import { BB, FULL, FORMATS, CHOICES, LATE, boardsIn, cutsIn, orbitsIn, scoreSeat } from "../engine/tournament.js"
import { IMPS, MISSED_IMPS, WIN_BONUS, WIN_MOST, crossImps, toImps, withPoints } from "../engine/imps.js"
import { OrbitCell } from "./Score.jsx"
import { MP } from "../engine/masterpoints.js"
import Reference from "./Definitions.jsx"
import { Page, impText, leadText, pct, signed, tone } from "./bits.jsx"

// Two made-up orbits at three tables, scored by the same code as a real one. Your chips come first.
const EXAMPLES = [
  { title: "You win chips, but someone did better", chips: [236, 264, 174], say: "You finished 18 big blinds up. Table 2 won more with your cards and table 3 lost some, so you lose IMPs to one, win more from the other and earn 1 matchpoint." },
  { title: "You lose chips, but less than the others", chips: [170, 140, 124], say: "Your seat had bad cards all orbit. You lost the least with them, so you win IMPs from both and earn 2 matchpoints." },
]
const sample = EXAMPLES[0].chips, gap = (i) => Math.abs(sample[0] - sample[i]) / BB
const sampleScore = scoreSeat(sample, BB, IMPS, WIN_BONUS)[0], late = withPoints({ imps: MISSED_IMPS, pct: LATE.missedPct, of: 2 }, WIN_BONUS)
function Example({ title, chips, say }) {
  const scores = scoreSeat(chips, BB, IMPS, WIN_BONUS)
  return <div><h4>{title}</h4>
    <ul className="same">{chips.map((c, i) => <li key={i} className={i ? "" : "me"}>
      <span>{i ? `Your seat at table ${i + 1}` : "You, at table 1"}</span>
      <span className="chips">{c.toLocaleString("en-US")}<small className={tone(c - FULL)}>{signed((c - FULL) / BB)} bb</small></span>
      <OrbitCell s={scores[i]} imps /></li>)}</ul>
    <p>{say}</p></div>
}

export default function About({ onBack, onMasterpoints }) {
  const F = FORMATS.open, long = FORMATS.extended, [first, last] = long.stages, [cut] = cutsIn(long)
  return <Page wide onBack={onBack}><div className="about"><h2>What are duplicate poker tournaments?</h2>
    <p>They are No Limit Hold'em tournaments where every table is dealt the same cards. The player in your seat at each of the other tables gets the same hole cards as you, and the same flop, turn and river. You are scored against those players, so what counts is how well you play your cards, not how good they are.</p>

    <h3>The format</h3>
    <ol>
      <li><b>Play an orbit.</b> An orbit is one deal for each seat at the table, so everyone has the button once. All stacks start at {FULL} chips and carry over from deal to deal, so you have to manage your stack.</li>
      <li><b>Compare.</b> When the orbit ends, your chips are compared with those of the players who sat in your seat at the other tables.</li>
      <li><b>Reset and move.</b> Stacks go back to even and you usually move to a new seat for the next orbit. If you lose all your chips, you are only out until then.</li>
      <li><b>Make the cut.</b> In extended tournaments, the players with the best scores go on to a smaller final stage after a set number of orbits. Scores carry over.</li>
    </ol>
    <p>In a {F.name.toLowerCase()} tournament, {F.size} players play {orbitsIn(F)} orbits at {F.stages[0].tables} tables of {F.stages[0].seats}, which is {boardsIn(F)} deals. Everyone plays to the end, and is compared with every other player at least once. In an {long.name.toLowerCase()} one, {long.size} players play {first.orbits} orbits at {first.tables} tables of {first.seats}, and the top {cut.at} play {last.orbits} more at {last.tables} tables of {last.seats}. The number of deals is fixed, and blinds never go up.</p>
    <div className="scroll"><table><thead><tr><th className="l">Tournament</th><th>Players</th><th>Cut to</th><th>Orbits</th><th>Deals</th></tr></thead>
      <tbody>{Object.values(CHOICES).map((f) => <tr key={f.name}><td className="l">{f.name}</td><td>{f.size}</td><td>{cutsIn(f).map((c) => c.at).join(", then ") || "no cut"}</td><td>{orbitsIn(f)}</td><td>{boardsIn(f)}</td></tr>)}</tbody></table></div>
    <p>There is an official tournament every day at 10 PM Eastern, with 72 deals and a cut to 12 halfway. It runs if at least one person signs up.</p>
    <p>Bots take any seats left empty. In a live tournament you have 30 seconds to act. You can join late until orbit {LATE.lastOrbit} is over, and each orbit you missed scores {impText(MISSED_IMPS, 0)} and {pct(LATE.missedPct, 0)} of the possible matchpoints, {signed(late.pts, 1)} points in all with three tables.</p>

    <h3>The scoring</h3>
    <p>Your score for an orbit is IMPs plus matchpoints. Your chips are compared with each player in your seat at the other tables.</p>
    <p><b>IMPs</b> (International Match Points) come from bridge team events and count by how much. Each lead wins 0 to 24 IMPs and each deficit loses as many. The average of your comparisons goes into your score.</p>
    <p><b>Matchpoints</b> (MP) count only who did better. You earn {WIN_BONUS} for each player you beat, however small the lead, and half that for each tie. They are added to your IMPs. An orbit can add {WIN_MOST * WIN_BONUS} at most, so with more than three tables each player is worth a little less.</p>
    {EXAMPLES.map((e) => <Example key={e.title} {...e} />)}
    <p>In the first example, being {gap(1)} bb behind table 2 is {impText(toImps(-gap(1)), 0)} and {gap(2)} bb ahead of table 3 is {impText(toImps(gap(2)), 0)}. That averages {impText(crossImps(sample[0], sample.slice(1), BB))}, and the player you beat adds {WIN_BONUS}, so you score {leadText(sampleScore)}. Winning by more is worth more, but less and less so: {impText(toImps(10), 0)} for 10 bb, {impText(toImps(50), 0)} for 50 bb and {impText(toImps(100), 0)} for 100 bb.</p>
    <p><b>Your total</b> is the sum of your orbits. An average orbit is worth {sampleScore.par} with three tables, and the highest total after the last orbit wins. Players who miss a cut finish below everyone who made it.</p>
    <p>Your matchpoints are also shown as a percentage of the most possible, where 50% is average. That percentage splits ties.</p>
    <p><b>Masterpoints</b> are a lifetime total, as in bridge. The top {pct(MP.depth, 0)} in official tournaments can earn them if they have an account. <button className="link inline" onClick={onMasterpoints}>See how they are awarded</button></p>

    <h3>More detail</h3>
    <Reference />
  </div></Page>
}
