import { useEffect, useState } from "react"
import { BB, FULL, STACKS, FORMATS, CHOICES, boardsIn, orbitsIn } from "../engine/tournament.js"
import { averagePct } from "../engine/rating.js"
import { GameList } from "./Games.jsx"
import { mpOf, mps } from "./Masterpoints.jsx"
import { ratingOf } from "./Ratings.jsx"
import { Page, Countdown, clockTime, useNow, mainText, ord } from "./bits.jsx"

const shape = (f) => f.stages.map((s) => `${s.tables} tables of ${s.seats} for ${s.orbits} orbits`).join(", then ")
const Formats = ({ val, set }) => <div className="formats" role="radiogroup" aria-label="Length">{Object.entries(CHOICES).map(([k, f]) => <button key={k} role="radio" aria-checked={k === val} className={k === val ? "on" : ""} onClick={() => set(k)}><b>{f.name}</b><span>{f.size} players · {boardsIn(f)} boards</span><small>{shape(f)}</small></button>)}</div>
export const Stacks = ({ val, set }) => <div className="pick"><span>Stack each orbit</span>{STACKS.map((v) => <button key={v} className={"chip " + (v === val ? "on" : "")} aria-pressed={v === val} onClick={() => set(v)}>{v / BB} bb</button>)}</div>

export default function Lobby({ name, setName, acct, onAccount, history, saved, onSolo, onResume, live, store, onOpen, onCreate, onAbout, onStats, onCoach, onPractice, onMasterpoints, onRatings, onAdmin, games, myGames, onGame, onNewGame, onCode, notice }) {
  const [mode, setMode] = useState(""), [fmt, setFmt] = useState("open"), [stack, setStack] = useState(FULL), [show, setShow] = useState(true), [msg, setMsg] = useState(""), [busy, setBusy] = useState(false)
  const [title, setTitle] = useState(""), [when, setWhen] = useState("5"), [at, setAt] = useState("")
  const now = useNow(5000), avg = averagePct(history), best = history.length ? Math.min(...history.map((h) => h.place)) : null
  const need = (f) => () => { if (!name.trim()) { setMsg("Enter a username first."); document.getElementById("name")?.focus(); return } setMsg(""); f() }
  // A daily tournament that nobody signed up for leaves the list when it closes.
  const [empty, setEmpty] = useState({}), over = live.filter((t) => t.closes < now && t.startAt > now - 3 * 3600e3).map((t) => t.id).join()
  useEffect(() => { if (store?.count) for (const id of over.split(",").filter(Boolean)) store.count(id).then((n) => setEmpty((e) => ({ ...e, [id]: !n })), () => {}) }, [over, store])
  const upcoming = live.filter((t) => t.startAt > now - 3 * 3600e3 && !empty[t.id]).sort((a, b) => a.startAt - b.startAt)
  const create = async () => {
    const startAt = when === "at" ? new Date(at).getTime() : Date.now() + when * 60e3
    if (!(startAt > Date.now() - 60e3)) return setMsg("Pick a start time in the future.")
    setBusy(true); try { await onCreate({ name: title.trim() || `${name.trim()}'s tournament`, format: fmt, stack, startAt, reveal: show }) } catch (e) { setMsg("Couldn't create it: " + (e.message || e.code || "no connection")) } setBusy(false)
  }
  if (mode === "solo") return <Page onBack={() => setMode("")}><h2>Play against bots</h2><Formats val={fmt} set={setFmt} /><Stacks val={stack} set={setStack} />
    <label className="check"><input type="checkbox" checked={show} onChange={(e) => setShow(e.target.checked)} /> Show each bot's player type while I play</label>
    <button className="b green full" onClick={() => onSolo({ format: fmt, stack, reveal: show })}>Start with {FORMATS[fmt].size - 1} bots</button></Page>
  if (mode === "create") return <Page onBack={() => setMode("")}><h2>Set up a live tournament</h2>
    <label className="field">Name<input id="title" value={title} maxLength={40} placeholder={`${name.trim()}'s tournament`} onChange={(e) => setTitle(e.target.value)} /></label>
    <Formats val={fmt} set={setFmt} /><Stacks val={stack} set={setStack} />
    <div className="pick"><span>Starts</span>{[["5", "In 5 min"], ["15", "15 min"], ["30", "30 min"], ["60", "1 hour"], ["at", "Pick a time"]].map(([v, l]) => <button key={v} className={"chip " + (v === when ? "on" : "")} aria-pressed={v === when} onClick={() => setWhen(v)}>{l}</button>)}</div>
    {when === "at" && <label className="field">Date and time<input id="startat" type="datetime-local" value={at} onChange={(e) => setAt(e.target.value)} /></label>}
    <label className="check"><input type="checkbox" checked={show} onChange={(e) => setShow(e.target.checked)} /> Show each bot's player type during play</label>
    <button className="b green full" disabled={busy} onClick={create}>{busy ? "Creating…" : "Create tournament"}</button>{msg && <p className="bad" role="alert">{msg}</p>}</Page>
  // Official tournaments go at the top; practices and ones players set up go at the bottom in another color.
  const others = store ? upcoming.filter((t) => !t.official) : []
  const event = (t) => <button key={t.id} className={"event" + (t.official ? "" : " made")} onClick={need(() => onOpen(t))}><span><b>{t.name}</b><small>{clockTime(t.startAt)} · {FORMATS[t.format].size} seats · {boardsIn(FORMATS[t.format])} boards</small></span><span className="go">{t.startAt > now ? <><Countdown to={t.startAt} /><small>open the lobby</small></> : <><b>Started</b><small>open</small></>}</span></button>
  const mp = mpOf(acct?.name), rated = ratingOf(acct?.name)
  return <Page>
    <nav className="tabs" aria-label="Your record"><button className="chip" onClick={onStats}>Player stats</button><button className="chip" onClick={onRatings}>Ratings{rated && <b> {Math.round(rated.r)}</b>}</button><button className="chip" onClick={onMasterpoints}>Masterpoints{mp > 0 && <b> {mps(mp)}</b>}</button></nav>
    <h1>Duplicate Poker</h1><p className="tag-line">Same cards. Different decisions. Who plays them better?</p>
    <button className="link inline what" onClick={onAbout}>What are duplicate poker tournaments?</button>
    {acct?.name ? <div className="whoami"><span>Playing as <b>{acct.name}</b></span><button className="link inline" onClick={onAccount}>Account</button></div> : <>
    <label className="field">Username<input id="name" value={name} maxLength={18} autoComplete="nickname" onChange={(e) => setName(e.target.value)} /></label>
    {onAccount && <button className="link inline" onClick={onAccount}>{acct ? "Finish your account: choose a username" : "Sign in or create an account to keep your username"}</button>}</>}
    {avg != null && <div className="rate"><div><b>{avg.toFixed(1)}%</b><small>average matchpoint percent</small></div><div><b>{history.length}</b><small>{history.length === 1 ? "tournament" : "tournaments"}</small></div><div><b>{ord(best)}</b><small>best finish</small></div></div>}
    {msg && <p className="bad" role="alert">{msg}</p>}
    {store && upcoming.filter((t) => t.official).map(event)}
    {!store && <p className="sub">Looking for live tournaments…</p>}
    {notice && <p className="bad" role="alert">{notice}</p>}
    {saved && <button className="b orange full" onClick={onResume}>Continue your {FORMATS[saved.format].name.toLowerCase()} tournament</button>}
    <button className="b green full" onClick={need(() => setMode("solo"))}>Play against bots</button>
    {store?.live && !store.readOnly && <button className="b blue full" onClick={need(() => setMode("create"))}>Set up a live tournament</button>}
    <button className="b blue full" onClick={need(onPractice)}>Practice against your habits</button>
    <button className="b slate full" onClick={need(onCoach)}>Your coach</button>
    {store && !store.live && <p className="note">Live tournaments need the shared server, which isn't set up on this copy. Anything you open here is saved in this browser only.</p>}
    {store?.readOnly && <p className="note">You can watch live tournaments here. To play in one, ask the owner to invite you as an Editor.</p>}
    {others.length > 0 && <section className="games"><h3>Practice and player-created tournaments</h3>{others.map(event)}</section>}
    {store && <GameList games={games} mine={myGames} store={store} onOpen={onGame} onCreate={need(onNewGame)} onCode={onCode} />}
    {history.length > 0 && <details><summary>Your past tournaments</summary><ul className="same">{history.slice(0, 20).map((h, i) => <li key={i}><span>{h.name}<small>{new Date(h.date).toLocaleDateString()}</small></span><span>{ord(h.place)} of {h.of}</span><span>{mainText(h)}</span></li>)}</ul></details>}
    <button className="link" onClick={onAdmin}>Admin</button>
  </Page>
}
export { shape, orbitsIn }
