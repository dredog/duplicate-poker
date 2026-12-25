import { useEffect, useMemo, useRef, useState } from "react"
import { compute, tablesToFollow, wholeField, openSeats, botField, FORMATS, LATE, lateUntil, BOTS, boardsIn, showsTypes } from "../engine/tournament.js"
import { seatOf } from "../store/index.js"
import { useFreshPage } from "../store/fresh.js"
import { eventAwards, scale } from "../engine/masterpoints.js"
import Play from "./Play.jsx"
import { LookBack } from "./Hands.jsx"
import { PlayerTypes, useTypeName } from "./PlayerTag.jsx"
import Standings, { cutLines } from "./Standings.jsx"
import { Page, Ask, Countdown, clockTime, useNow, pct, onImps, impText } from "./bits.jsx"
import { mainScore, MISSED_IMPS } from "../engine/imps.js"
import { shape } from "./Lobby.jsx"
import { AlertSwitch, useTurnAlerts } from "./Alerts.jsx"

// A live tournament: sign-up before the start, late entry early on, watching after that.
const Signed = ({ p, you }) => { const type = useTypeName(p.name); return <li className="human">{p.name}{you ? " (you)" : ""}{type && <small> {type}</small>}</li> }
export default function Live(props) {
  const [names, setNames] = useState([])
  return <PlayerTypes names={names}><Event {...props} setNames={setNames} /></PlayerTypes>
}
function Event({ t, store, who, onExit, onFinish, onAccount, setNames }) {
  const [data, setData] = useState(null), [err, setErr] = useState(""), [busy, setBusy] = useState(false), [slow, setSlow] = useState(false), [watching, setWatching] = useState(false), [taken, setTaken] = useState(false), [lost, setLost] = useState(false), [quitting, setQuitting] = useState(false)
  const pids = useRef(who.pids); pids.current = who.pids
  useEffect(() => {
    const i = setTimeout(() => setSlow(true), 10000)
    const seen = {}, want = (d) => tablesToFollow(t, d.slots, d.logs, +Object.keys(d.slots).find((i) => pids.current.includes(d.slots[i].pid)), seen)
    const off = store.watch(t.id, (d) => { clearTimeout(i); setSlow(false); setLost(false); setData(d) }, () => setLost(true), want)
    return () => { clearTimeout(i); off() }
  }, [t.id, store])
  const now = useNow(1000), F = FORMATS[t.format], cache = useRef({})
  const slots = data?.slots || {}, people = Object.values(slots), mine = Object.keys(slots).find((i) => who.pids.includes(slots[i].pid))
  const signed = people.map((p) => p.name).join("\n")
  useEffect(() => setNames(signed ? signed.split("\n") : []), [signed, setNames])
  const begun = now >= t.startAt && people.length > 0, closed = now > t.closes && !people.length
  useFreshPage(store.kind === "firebase" && !begun)
  const res = useMemo(() => (data && begun ? compute(t, data.slots, data.logs, cache.current) : null), [t, data, begun])
  const any = !!data && Object.values(data.logs).some((l) => Object.keys(l).length), g = res ? res.g : 0
  const canLate = !res || (!res.done && (!any || g < lateUntil(F))), full = people.length >= F.size
  useTurnAlerts({ t, store, data, res, mine })
  const alerts = (small) => mine != null && <AlertSwitch t={t} store={store} seat={+mine} slot={slots[mine]} small={small} />
  const enter = async () => {
    setBusy(true); setErr(""); setTaken(false)
    try {
      if (!who.uid && await store.auth?.taken(who.name)) { setTaken(true); setBusy(false); return }
      let ok = false
      for (const i of openSeats(t, slots).slice(0, 6)) { ok = await store.claim(t.id, i, { ...seatOf(who), from: begun && any ? g + 1 : 0, at: Date.now() }); if (ok) break }
      if (!ok) setErr("Someone took that seat. Try again.")
    } catch (e) { setErr("Couldn't save your seat: " + (e.message || e.code || "no connection")) }
    setBusy(false)
  }
  // A page left open since before an update would work the bots out differently from everyone else.
  if (t.bots > BOTS) return <Page onBack={onExit}><h2>{t.name}</h2><p className="sub">This tournament needs the newest version of the game.</p><button className="b green full" onClick={() => location.reload()}>Reload the page</button></Page>
  if (!data) return <Page onBack={onExit}><h2>{t.name}</h2><p className="sub">{err || (slow || lost ? "The tournament can't be reached yet. Still trying." : "Loading…")}</p></Page>
  if (closed) return <Page onBack={onExit}><h2>{t.name}</h2><p className="sub">Nobody signed up, so this one wasn't played. The next one is on the front page.</p></Page>
  if (begun && mine != null) return <Play t={t} data={data} store={store} me={+mine} alerts={alerts(true)} onExit={onExit} onFinish={(r) => onFinish(t, r, +mine)} />
  if (res && (watching || !canLate || full)) return <Page wide onBack={onExit}><h2>{t.name}</h2><p className="sub">{res.done ? "This tournament is over." : `Orbit ${g + 1} is being played. ${full ? "Every seat is taken." : "Entry has closed."}`}</p><Standings rows={wholeField(res)} awards={eventAwards(t, slots, res).rows} reveal={res.done || showsTypes(t)} cuts={cutLines(F, res.stage, res.done)} /><LookBack orbits={res.orbits} reveal={res.done || showsTypes(t)} /></Page>
  return <Page wide onBack={onExit}><div className="over">Live tournament</div><h2>{t.name}</h2>
    <div className="when">{begun ? <b>Under way, orbit {g + 1}</b> : now < t.startAt ? <><Countdown to={t.startAt} /><span>until {clockTime(t.startAt)}</span></> : <b>Starts when the first player sits down</b>}</div>
    <p className="sub">{shape(F)}. {boardsIn(F)} boards in all.{F.stages.length === 1 && " There is no cut, so everyone plays to the end."}</p>
    {t.official && store.auth && <Prizes t={t} size={F.size} people={people} seat={slots[mine]} who={who} onAccount={onAccount} />}
    {mine != null ? <div className="where in"><b>You're in.</b> Keep this page open, or come back before the start. Play begins by itself.{alerts()}</div>
      : store.readOnly ? <p className="note">You can watch here. To play, ask the owner to invite you as an Editor.</p>
        : <><button className="b green full" disabled={busy || full} onClick={enter}>{busy ? "Saving your seat…" : begun && any ? "Enter late" : "Take a seat"}</button>
          <p className="note">{begun && any ? `You take over a bot's seat from orbit ${g + 2} and score ${pct(LATE.missedPct, 0)}${onImps({ main: mainScore(t) }) ? ` of the possible matchpoints and ${impText(MISSED_IMPS, 0)}` : " of the possible matchpoints"} for ${g ? `each of the ${g + 1} orbits` : "the orbit"} you missed.` : `Can't make the start? You can join until orbit ${lateUntil(F)} is over.`}</p></>}
    {err && <p className="bad" role="alert">{err}</p>}
    {taken && <p className="bad" role="alert">{who.name} belongs to an account. If it's yours, <button className="link inline" onClick={onAccount}>sign in</button>. Otherwise go back and pick another username.</p>}
    <h3>{people.length} {people.length === 1 ? "player" : "players"} signed up. Bots fill the other {F.size - people.length} seats.</h3>
    <ul className="names">{people.sort((a, b) => a.at - b.at).map((p) => <Signed key={p.pid} p={p} you={who.pids.includes(p.pid)} />)}{botField(t).map((b, i) => (slots[i] ? null : <li key={i}>{b.name}</li>))}</ul>
    {mine != null && !begun && <button className="link" onClick={() => setQuitting(true)}>Give up my seat</button>}
    {quitting && mine != null && !begun && <Ask title="Give up your seat?" yes="Give up my seat" no="Keep my seat" onYes={() => store.leave(t.id, mine)} onClose={() => setQuitting(false)}>A bot or another player can take it. You can take a seat again while there is one free.</Ask>}
    {res && !mine && <button className="link" onClick={() => setWatching(true)}>Just watch the standings</button>}
  </Page>
}
// What an official tournament is worth with the players signed up so far.
function Prizes({ t, size, people, seat, who, onAccount }) {
  const pay = scale(size, people.length + !seat, t.level)
  return <p className="note"><b>Awards masterpoints.</b> First place earns {pay[0].toFixed(2)} {seat ? "with the players so far" : "if you join"}, and the top {pay.length} are paid. It grows with every player who joins.{" "}
    {!who.uid && !seat && <><button className="link inline" onClick={onAccount}>Sign in or create an account</button> before you take a seat to earn them.</>}
    {seat && !seat.uid && "Your seat was taken without an account, so it can't earn them. To change that before the start, give up your seat, sign in and take a seat again."}</p>
}
