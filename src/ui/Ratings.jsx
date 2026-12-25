import { useEffect, useState } from "react"
import { RATED } from "../ratings.data.js"
import { RATING, ratings, chance, botRating } from "../engine/ratings.js"
import { TYPES, BOTS } from "../engine/profiles.js"
import { userKey } from "../engine/stats.js"
import { waitingAwards } from "../store/masterpoints.js"
import { Page, ord, pct, signed, tone } from "./bits.jsx"

const whole = (x) => Math.round(x), few = (n) => +n.toFixed(1)
const times = (n) => (n === 1 ? "1 tournament" : `${n} tournaments`)
export const ratingOf = (name) => ratings(RATED, Date.now()).find((p) => p.user === userKey(name || ""))
// The range a player's true rating is in, 19 times out of 20.
export const between = (p) => `between ${whole(p.r - p.range)} and ${whole(p.r + p.range)}`

export default function Ratings({ store, acct, onAccount, onBack }) {
  const [waiting, setWaiting] = useState([])
  useEffect(() => { let on = true; waitingAwards(store).then((w) => on && setWaiting(w.map((e) => e.rated).filter((e) => e && !RATED.some((x) => x.id === e.id))), () => {}); return () => { on = false } }, [store])
  const now = Date.now(), all = ratings(RATED, now), me = userKey(acct?.name || ""), mine = all.find((p) => p.user === me)
  const soon = waiting.some((e) => e.rows.some((r) => r.user === me)) && ratings([...RATED, ...waiting], now).find((p) => p.user === me)
  const bots = Object.keys(TYPES).map((k) => [TYPES[k].name, botRating(k, BOTS)]).sort((a, b) => b[1] - a[1])
  return <Page wide onBack={onBack}><h2>Ratings</h2>
    {mine ? <div className="big"><b>{whole(mine.r)}</b><span>Your true rating is probably {between(mine)}, going by {times(mine.log.length)}.{mine.provisional && " It is provisional until that range gets smaller."}</span></div>
      : acct?.name ? <p className="sub">You get a rating when your first official tournament has been recorded.</p>
        : <p className="sub">Ratings go to players with an account. {onAccount && <button className="link inline" onClick={onAccount}>Sign in or create one</button>}</p>}
    {soon && <p className="note">Your latest result is waiting to be confirmed. With it, your rating will be {whole(soon.r)}.</p>}
    {all.length > 0 && <table className="stand"><caption>All players</caption><thead><tr><th>#</th><th className="l">Player</th><th>Played</th><th><abbr title="The true rating is within this many points, 19 times out of 20">Give or take</abbr></th><th>Rating</th></tr></thead>
      <tbody>{all.map((p, i) => <tr key={p.user} className={p.user === me ? "me" : ""}><td>{i + 1}</td><td className="l">{p.name}{p.provisional && <em className="tag">provisional</em>}</td><td>{p.log.length}</td><td>{whole(p.range)}</td><td><b>{whole(p.r)}</b></td></tr>)}</tbody></table>}
    {mine && <><h3>Your tournaments</h3>
      <ul className="same">{mine.log.toReversed().slice(0, 30).map((x) => <li key={x.id}><span>{x.name}<small>{ord(x.place)} of {x.of}. Ahead of {few(x.actual)} of {x.met} rated players and bots, where {few(x.expected)} was expected.</small></span><span className={tone(whole(x.to) - whole(x.from))}>{signed(whole(x.to) - whole(x.from))}</span><span>{whole(x.to)}</span></li>)}</ul></>}
    <h3>How it works</h3>
    <p className="note">A rating says how good a player's results are for the field they met. Before each official tournament it says how many of the others you should finish ahead of. Do better and it goes up, do worse and it goes down. Beating strong players counts for more than beating weak ones.</p>
    <p className="note">Everyone starts at {RATING.start}, which is also the rating of the Balanced bot. Someone 100 points better than you finishes ahead of you in {pct(chance(100), 0)} of standard tournaments, and someone 200 points better in {pct(chance(200), 0)}.</p>
    <p className="note">Luck decides much of a single tournament, so each rating comes with a range. Your first results move it a lot, and later ones less. The range narrows as you play and widens again while you're away.</p>
    <p className="note">Only your place counts, not by how much you won. Longer tournaments count for more. You must have an account and play at least half of your orbits yourself. Unlike masterpoints, a rating can go down.</p>
    <h3>Where the bots stand</h3>
    <p className="note">Bots have fixed ratings, measured in simulated tournaments.</p>
    <ul className="same">{bots.map(([name, r]) => <li key={name}><span>{name}</span><span /><span>{r}</span></li>)}</ul>
  </Page>
}
