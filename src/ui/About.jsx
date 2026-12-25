import { BB, FULL, FORMATS, CHOICES, LATE, boardsIn, cutsIn, orbitsIn, scoreSeat } from "../engine/tournament.js"
import { IMPS, WIN_BONUS, missedImps, crossImps, toImps } from "../engine/imps.js"
import { OrbitCell } from "./Score.jsx"
import { MP } from "../engine/masterpoints.js"
import Reference from "./Definitions.jsx"
import { Page, impText, pct, signed, tone } from "./bits.jsx"

// Two made-up orbits at three tables, scored by the same code as a real one. Your chips come first.
const EXAMPLES = [
  { title: "You win chips, but someone did better", chips: [236, 264, 174], say: "You finished 18 big blinds up. Table 2 won more with your cards and table 3 lost some, so you lose IMPs to one and win more from the other." },
  { title: "You lose chips, but less than the others", chips: [170, 140, 124], say: "Your seat had bad cards all orbit. You lost the least with them, so you win IMPs from both." },
]
const sample = EXAMPLES[0].chips, gap = (i) => Math.abs(sample[0] - sample[i]) / BB
// What one comparison is worth, such as "+8 and +3, which makes +11 IMPs".
const worth = (bb) => { const n = toImps(bb), b = WIN_BONUS * Math.sign(bb); return b ? `${signed(n)} and ${signed(b)}, together ${impText(n + b, 0)}` : impText(n, 0) }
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
    <p>There is an official tournament every day at 10 PM Eastern. It runs if at least one person signs up.</p>
    <p>Bots take any seats left empty. In a live tournament you have 30 seconds to act. You can join late until orbit {LATE.lastOrbit} is over, and each orbit you missed scores {impText(missedImps(WIN_BONUS))} and {pct(LATE.missedPct, 0)} of the possible matchpoints.</p>

    <h3>The scoring</h3>
    <p>Each orbit is scored in IMPs (International Match Points), as in bridge team events. Your chips are compared with each player in your seat at the other tables. Each lead or deficit becomes 0 to 24 IMPs, more for a bigger gap.{WIN_BONUS > 0 && ` Then every player you beat adds ${WIN_BONUS} IMPs, however small the lead, and every player who beats you takes off ${WIN_BONUS}. A tie is 0.`} The average is your score for the orbit.</p>
    {EXAMPLES.map((e) => <Example key={e.title} {...e} />)}
    <p>In the first example, being {gap(1)} bb behind table 2 is {worth(-gap(1))}, and {gap(2)} bb ahead of table 3 is {worth(gap(2))}, so you score {impText(crossImps(sample[0], sample.slice(1), BB, IMPS, WIN_BONUS))}. {WIN_BONUS > 0 ? "Before the bonus, winning" : "Winning"} by more is worth more, but less and less so: {impText(toImps(10), 0)} for 10 bb, {impText(toImps(50), 0)} for 50 bb and {impText(toImps(100), 0)} for 100 bb.</p>
    <p><b>Your total</b> is the sum of your orbits. 0 is average, and the highest total after the last orbit wins. Players who miss a cut finish below everyone who made it.</p>
    <p><b>Matchpoints</b> (MP) are a second score, shown beside your IMPs. You earn 1 MP for each player in your seat who finished with fewer chips than you, and ½ MP for each tie, however big the gap. Overall they are a percentage of the most possible, where 50% is average. They split ties in IMPs{WIN_BONUS > 0 && ", and the IMP bonus for each player you beat gives them a share in the main score too"}.</p>
    <p><b>Masterpoints</b> are a lifetime total, as in bridge. The top {pct(MP.depth, 0)} in official tournaments can earn them if they have an account. <button className="link inline" onClick={onMasterpoints}>See how they are awarded</button></p>

    <h3>More detail</h3>
    <Reference />
  </div></Page>
}
