import { useEffect, useState } from "react"
import { emptyStats, addStats, userKey, TAG_HANDS } from "../engine/stats.js"
import { emptyCoach, addCoach, TENDENCIES, readOf } from "../engine/coach.js"
import { startRead, mergeRead, plans } from "../engine/exploit.js"
import { BASELINE, BY_SIZE } from "../engine/baseline.js"
import { loadStats } from "../store/stats.js"
import Standings from "./Standings.jsx"
import { LookBack } from "./Hands.jsx"
import { Page, pct, ord, leadText, leadTone } from "./bits.jsx"

const LABEL = {
  vpip: "Hands played (VPIP)", pfr: "Raises before the flop (PFR)", three: "3-bet", f3b: "Fold to 3-bet", steal: "Steal", fsteal: "Fold to steal", cbet: "C-bet",
  fcb: "Fold to c-bet", late: "Fold to a turn or river bet", afq: "Aggression after the flop", wtsd: "Went to showdown",
}
export const Plans = ({ read, title }) => {
  const list = plans(read || {}); if (!list.length) return null
  return <><h3>{title}</h3><ul className="same plans">{list.map((x) => <li key={x.k}><span>{LABEL[x.k]}<small>{read[x.k] > 0 ? "more" : "less"} than Balanced</small></span><span>{x.does}</span></li>)}</ul></>
}

export default function PracticeSetup({ name, onStart, onBack, saved, onResume }) {
  const user = userKey(name), [data, setData] = useState(null)
  useEffect(() => { let on = true; setData(null); loadStats(user).then((d) => on && setData(d)); return () => { on = false } }, [user])
  if (!data) return <Page onBack={onBack}><h2>Practice</h2><p className="sub">Loading your stats…</p></Page>
  const stats = data.rows.reduce(addStats, emptyStats()), coach = data.rows.reduce((c, r) => addCoach(c, r.coach), emptyCoach()), known = startRead(stats, coach), read = readOf(...mergeRead(known, emptyStats(), emptyCoach()))
  const ready = stats.hands >= TAG_HANDS, any = plans(read).length > 0
  return <Page wide onBack={onBack}><h2>Practice against bots that go after your habits</h2>
    <p className="sub">Six orbits, 36 boards, against five Exploiters. They start from {stats.hands ? `your ${stats.hands.toLocaleString("en-US")} saved hands` : "nothing, because you have no saved hands yet"} and learn more after every orbit.</p>
    {ready && <Plans read={read} title="What they'll do to you at the start" />}
    {!ready && <p className="note">The bots act on what they know, but your habits aren't listed here until you have {TAG_HANDS} saved hands. You have {TAG_HANDS - stats.hands} to go, and practice hands don't count.</p>}
    {ready && !any && <p className="note">They haven't found a habit to go after yet, so they start out playing like Balanced.</p>}
    <p className="note">You are scored against a Balanced and a TAG bot who hold your cards against the same opponents. Practice doesn't count toward your stats, your player type or your average.</p>
    {saved && <button className="b orange full" onClick={onResume}>Continue your practice</button>}
    <button className="b green full" onClick={() => onStart(known, ready)}>{saved ? "Start a new practice" : "Start practice"}</button></Page>
}

const rate = (a) => (a[1] ? pct(a[0] / a[1], 0) : "–")
export function PracticeEnd({ res, me, t, onExit }) {
  const my = res.standings.find((r) => r.id === me), [s, c] = res.session, of = (k) => (TENDENCIES[k].src === "coach" ? c : s)[k]
  const rows = !t.habits ? [] : Object.keys(TENDENCIES).filter((k) => of(k)[1] >= 5)
  return <Page wide onBack={onExit} back="Back to the lobby">
    <div className="over">Practice · Result</div>
    <h2>{my.place === 1 ? "You beat both bots with your cards" : `You finished ${ord(my.place)} of ${res.standings.length}`}</h2>
    <div className="big"><b className={leadTone(my)}>{leadText(my)}</b><span>in total over {my.n} orbits. The other two held your cards against the same Exploiters.</span><p className="imp-line">{pct(my.pct)} of the possible matchpoints</p></div>
    <Standings rows={res.standings} me={me} reveal />
    <LookBack orbits={res.orbits} me={me} reveal />
    {rows.length > 0 && <><h3>Did your habits change?</h3>
      <table className="sits"><thead><tr><th className="l">Habit</th><th>Before</th><th>This time</th><th>Balanced</th></tr></thead>
        <tbody>{rows.map((k) => <tr key={k}><td className="l">{LABEL[k]}</td><td>{t.known?.[k]?.[1] >= 5 ? rate(t.known[k]) : "–"}</td><td><b>{rate(of(k))}</b><small>{of(k)[0]} of {of(k)[1]}</small></td><td>{pct(BY_SIZE[k]?.[6] ?? BASELINE[k], 0)}</td></tr>)}</tbody></table>
      <p className="note">36 boards is a small sample, so look for large moves only.</p></>}
    {t.habits && <Plans read={res.read} title="What they'd go after next" />}
  </Page>
}
