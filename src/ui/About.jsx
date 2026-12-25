import { BB, FULL, FORMATS, LATE, boardsIn, cutsIn, orbitsIn, scoreSeat } from "../engine/tournament.js"
import { MISSED_IMPS, crossImps, toImps } from "../engine/imps.js"
import { MP } from "../engine/masterpoints.js"
import { Page, impText, mpText, pct, signed, tone } from "./bits.jsx"

// Two made-up orbits at three tables, scored by the same code as a real one. Your chips come first.
const EXAMPLES = [
  { title: "You win chips, but someone did better", chips: [236, 264, 174], say: "You finished 18 big blinds up. Table 2 won more with your cards and table 3 lost some, so you beat one of the two and earn 1 MP out of 2." },
  { title: "You lose chips, but less than the others", chips: [170, 140, 124], say: "Your seat had bad cards all orbit. You lost the least with them, so you earn 2 MP, the most possible." },
]
const sample = EXAMPLES[0].chips, gap = (i) => Math.abs(sample[0] - sample[i]) / BB
function Example({ title, chips, say }) {
  const scores = scoreSeat(chips, BB)
  return <div><h4>{title}</h4>
    <ul className="same">{chips.map((c, i) => <li key={i} className={i ? "" : "me"}>
      <span>{i ? `Your seat at table ${i + 1}` : "You, at table 1"}</span>
      <span className="chips">{c.toLocaleString("en-US")}<small className={tone(c - FULL)}>{signed((c - FULL) / BB)} bb</small></span>
      <span className={"res " + tone(scores[i].pct - .5)}>{mpText(scores[i])}</span></li>)}</ul>
    <p>{say}</p></div>
}

export default function About({ onBack, onDefs, onMasterpoints }) {
  const F = FORMATS.standard, [first, last] = F.stages, [cut] = cutsIn(F), open = FORMATS.open
  return <Page wide onBack={onBack}><div className="about"><h2>What are duplicate poker tournaments?</h2>
    <p>They are No Limit Hold'em tournaments where every table is dealt the same cards. The player in your seat at each of the other tables gets the same hole cards as you, and the same flop, turn and river. You are scored against those players, so what counts is how well you play your cards, not how good they are.</p>

    <h3>The format</h3>
    <ol>
      <li><b>Play an orbit.</b> An orbit is one deal for each seat at the table, so everyone has the button once. All stacks start at {FULL} chips and carry over from deal to deal, so you have to manage your stack.</li>
      <li><b>Compare.</b> When the orbit ends, your chips are compared with those of the players who sat in your seat at the other tables.</li>
      <li><b>Reset and move.</b> Stacks go back to even and you usually move to a new seat for the next orbit. If you lose all your chips, you are only out until then.</li>
      <li><b>Make the cut.</b> In most formats, the players with the best scores go on to a smaller final stage after a set number of orbits. Scores carry over.</li>
    </ol>
    <p>In a {F.name.toLowerCase()} tournament, {F.size} players play {first.orbits} orbits at {first.tables} tables of {first.seats}. The top {cut.at} then play {last.orbits} more at {last.tables} tables of {last.seats}. That is {boardsIn(F)} deals. A tournament with no cut has a single stage: all {open.size} players stay in for {orbitsIn(open)} orbits, enough for each of them to be compared with every other player at least once. The number of deals is fixed, and blinds never go up.</p>
    <div className="scroll"><table><thead><tr><th className="l">Tournament</th><th>Players</th><th>Cut to</th><th>Orbits</th><th>Deals</th></tr></thead>
      <tbody>{Object.values(FORMATS).map((f) => <tr key={f.name}><td className="l">{f.name}</td><td>{f.size}</td><td>{cutsIn(f).map((c) => c.at).join(", then ") || "no cut"}</td><td>{orbitsIn(f)}</td><td>{boardsIn(f)}</td></tr>)}</tbody></table></div>
    <p>Bots take any seats left empty. In a live tournament you have 30 seconds to act. You can join late until orbit {LATE.lastOrbit} is over (orbit 1 in a short tournament), and each orbit you missed scores {pct(LATE.missedPct, 0)} of the possible matchpoints and {impText(MISSED_IMPS, 0)}.</p>

    <h3>The scoring</h3>
    <p>Each orbit is scored in matchpoints (MP), as in duplicate bridge. You earn 1 MP for each player in your seat who finished with fewer chips than you, and ½ MP for each tie.</p>
    {EXAMPLES.map((e) => <Example key={e.title} {...e} />)}
    <p>Matchpoints ignore how many chips you win or lose by. Beating someone by 1 chip is worth the same as beating them by 100.</p>
    <p><b>Your overall score</b> is a percentage, so scores can be compared between tournaments of different sizes. Each orbit's MP are taken as a share of the most possible in that orbit, and those shares are averaged. In the examples, 1 of 2 MP is 50% and 2 of 2 MP is 100%, which makes 75% overall. An average player scores 50%. The highest score after the last orbit wins. Players who miss a cut finish below everyone who made it.</p>
    <p><b>Ties</b> are split by “vs field”: the big blinds you won, compared with the average of the others in your seat.</p>
    <p><b>IMPs</b> (International Match Points) are a second score, from bridge team events. They do count how far ahead or behind you finished. Each comparison is turned into IMPs, and their average is your score for the orbit. In the first example, being {gap(1)} bb behind table 2 is {impText(toImps(-gap(1)), 0)} and {gap(2)} bb ahead of table 3 is {impText(toImps(gap(2)), 0)}, so you score {impText(crossImps(sample[0], sample.slice(1), BB))}. IMPs add up over the orbits and are shown beside your matchpoints, but only matchpoints decide places and cuts.</p>
    <p><b>Masterpoints</b> are a lifetime total, as in bridge. The top {pct(MP.depth, 0)} in official tournaments can earn them if they have an account. <button className="link inline" onClick={onMasterpoints}>See how they are awarded</button></p>
    <button className="b slate full" onClick={onDefs}>IMP scale, player types, charts and poker terms</button>
  </div></Page>
}
