import { useEffect, useState } from "react"
import { emptyStats, addStats, userKey, TAG_HANDS } from "../engine/stats.js"
import { emptyCoach, addCoach, advise, situations, SITS } from "../engine/coach.js"
import { loadStats } from "../store/stats.js"
import { Page, MiniCards, pct, signed, tone } from "./bits.jsx"

const boards = (n) => `${n} ${n === 1 ? "board" : "boards"}`
const DID = { // what happened, seen from my seat
  pass: (n) => `You folded before the flop. ${others(n)} played on.`, enter: (n) => `You played. ${others(n)} folded before the flop.`,
  quit: (n) => `You folded after the flop. ${others(n)} stayed to the end.`, hang: (n) => `You stayed to the end. ${others(n)} folded after the flop.`,
  same: (n) => (n === 1 ? "You and one other player both stayed in." : `You and ${n} others all stayed in.`),
}
const others = (n) => (n === 1 ? "One other player" : `${n} others`)

// Single boards where the same cards went very differently elsewhere.
export function Swings({ list, title }) {
  if (!list.length) return null
  return <><h3>{title}</h3><ul className="swings">{list.map((x, i) => <li key={i}>
    <span><MiniCards cs={x.c} /> <b>{x.p}</b><small>{x.t ? x.t + ", " : ""}orbit {x.o}, board {x.b}</small></span>
    <span>{DID[x.k](x.n)}</span>
    <span className="chips"><b className={tone(x.x)}>{signed(x.x, 1)} bb</b><small>you {signed(x.me, 1)}, they {signed(x.them, 1)}</small></span></li>)}</ul></>
}

function Tip({ a, i }) {
  const s = a.sitStat, worse = s && s.mean < s.usual
  return <li><h3>{i + 1}. {a.title}{!a.clear && <em className="tag">early sign</em>}</h3>
    <p className="nums">{WHAT[a.name]} <b>{pct(a.p, 0)}</b> of the time, {a.did} of {a.n}. The Balanced bot does it <b>{pct(a.base, 0)}</b>.</p>
    <p>{a.hurts}</p><p><b>Try this:</b> {a.fix}</p>
    {s && <p className="note">{SITS[s.k].you}: {boards(s.n)}, and you came out <b className={tone(s.mean)}>{signed(s.mean, 1)} bb</b> a board against the same cards. Balanced averages {signed(s.usual, 1)}. {!worse ? "So far this hasn't cost you." : s.t < -2 ? "This is costing you chips." : "It may be costing you, but it's too early to be sure."}</p>}</li>
}
const WHAT = {
  vpip: "You put chips in by choice before the flop", pfr: "You raise before the flop", three: "You re-raise when facing one raise", f3b: "You fold your open to a 3-bet",
  steal: "You raise first in from CO, BTN or SB", fsteal: "You fold a blind to a late raise", cbet: "You bet the flop after raising", fcb: "You fold to a flop bet from the raiser",
  late: "You fold to a turn or river bet", afq: "After the flop, you choose a bet or raise over a call or fold", wtsd: "You go to showdown after seeing the flop",
}
const CHART = [
  ["oLoose", "First in, played a hand the charts fold"], ["oTight", "First in, folded a hand the charts play"], ["limp", "First in, just called with a hand the charts raise"],
  ["dLoose", "Against a raise, played a hand the charts fold"], ["dTight", "Against a raise, folded a hand the charts play"],
]

export default function Coach({ name, onBack, onStats, onPractice }) {
  const user = userKey(name), [data, setData] = useState(null)
  useEffect(() => { let on = true; setData(null); if (user) loadStats(user).then((d) => on && setData(d)); return () => { on = false } }, [user])
  if (!user) return <Page onBack={onBack}><h2>Your coach</h2><p className="sub">Enter a username in the lobby first. Your games are saved under it.</p></Page>
  if (!data) return <Page onBack={onBack}><h2>Your coach</h2><p className="sub">Loading…</p></Page>
  const rows = data.rows, stats = rows.reduce(addStats, emptyStats()), coach = rows.reduce((c, r) => addCoach(c, r.coach, { t: r.title || "Against bots" }), emptyCoach())
  // Tendencies wait for enough hands. How boards went against the same cards isn't a tendency, so it always shows.
  const ready = stats.hands >= TAG_HANDS, tips = ready ? advise(stats, coach) : [], sits = situations(coach), spots = !ready ? [] : CHART.filter(([k]) => coach[k][1] >= 5)
  return <Page wide onBack={onBack}><h2>Your coach</h2>
    <p className="sub">{name.trim()}, {stats.hands.toLocaleString("en-US")} hands. {ready && "Compared with the Balanced bot at the table sizes you played."}</p>
    {!ready ? <div className="where"><b>Your tendencies show after {TAG_HANDS} hands.</b><br />{TAG_HANDS - stats.hands} to go. Until then, see how you did against people with the same cards.</div>
      : tips.length ? <ol className="tips">{tips.map((a, i) => <Tip key={a.name} a={a} i={i} />)}</ol>
      : <div className="where in"><b>No clear leaks yet.</b> Your numbers are close to the Balanced bot's, or there aren't enough hands to tell them apart.</div>}
    {onPractice && <button className="b green full" onClick={onPractice}>{ready ? "Practice against bots that use this" : "Practice against bots that learn your habits"}</button>}
    {sits.length > 0 && <><h3>Same cards, different choices</h3>
      <p className="note">Everyone here held your exact cards in your exact seat, so this isn't about good or bad cards. The numbers are big blinds a board. Opponents still act differently, so small samples swing a lot.</p>
      <div className="scroll"><table className="sits"><thead><tr><th className="l">What happened</th><th>Boards</th><th>You gained</th><th>Balanced</th></tr></thead>
        <tbody>{sits.map((x) => <tr key={x.k}><td className="l">{SITS[x.k].you}</td><td>{x.n}</td><td className={Math.abs(x.t) >= 2 ? tone(x.t) : ""}>{signed(x.mean, 1)} bb{Math.abs(x.t) < 2 && <small>may be chance</small>}</td><td>{signed(x.usual, 1)} bb</td></tr>)}</tbody></table></div></>}
    {spots.length > 0 && <><h3>Your first decision, against the charts</h3>
      <table className="sits"><tbody>{spots.map(([k, l]) => <tr key={k}><td className="l">{l}</td><td><b>{pct(coach[k][0] / coach[k][1], 0)}</b><small>{coach[k][0]} of {coach[k][1]}</small></td></tr>)}</tbody></table>
      <p className="note">Only hands where the charts are clear are counted. The charts are under “What are duplicate poker tournaments?” in the lobby.</p></>}
    <Swings list={coach.worst} title="Boards worth another look" /><Swings list={coach.best} title="Your best boards" />
    {!data.shared && <p className="note">These are the games saved in this browser only. The shared stats can't be reached right now.</p>}
    <button className="link" onClick={onStats}>See all your stats</button>
  </Page>
}
