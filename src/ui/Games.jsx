import { bbOf, FULL } from "../engine/tournament.js"
import { useEffect, useState } from "react"
import { GAME_SEATS, MIN_DEALS, MAX_DEALS, orbitCount, dealsInOrbit } from "../engine/games.js"
import { Page } from "./bits.jsx"
import { Stacks } from "./Lobby.jsx"

const many = (n, w) => `${n} ${w}${n === 1 ? "" : "s"}`
export const orbitsText = (t) => {
  const n = orbitCount(t), last = dealsInOrbit(t, n - 1)
  if (last === GAME_SEATS) return `${many(n, "orbit")} of ${GAME_SEATS} deals`
  return `${many(n - 1, "orbit")} of ${GAME_SEATS} deals, then a short one of ${last}`
}

// The list on the front page: public games, plus any this browser has opened or joined.
export function GameList({ games, mine, store, onOpen, onCreate, onCode }) {
  const [all, setAll] = useState(false), [code, setCode] = useState(""), [counts, setCounts] = useState({})
  const open = games.map((t) => ({ t, played: mine[t.id]?.played ?? null }))
    .sort((a, b) => rankOf(b) - rankOf(a) || b.t.startAt - a.t.startAt)
  const shown = all ? open : open.slice(0, 5), ids = shown.map((x) => x.t.id).join()
  useEffect(() => {
    let on = true
    for (const id of ids ? ids.split(",") : []) store.count(id).then((n) => on && setCounts((c) => ({ ...c, [id]: n }))).catch(() => {})
    return () => { on = false }
  }, [ids, store])
  return <section className="games"><h3>Stand-alone games</h3>
    <p className="note">You against five bots, whenever you like. Everyone in a game gets the same cards and the same bots.</p>
    {shown.map(({ t, played }) => <button key={t.id} className="event solo" onClick={() => onOpen(t)}>
      <span><b>{t.name}</b><small>{t.deals} deals · {t.stack / bbOf(t)} bb{counts[t.id] != null ? ` · ${many(counts[t.id], "player")}` : ""}{t.public ? "" : " · invite only"}</small></span>
      <span className="go"><b>{played == null ? "Play" : played >= t.deals ? "Results" : "Continue"}</b>{played != null && played < t.deals && <small>{played} of {t.deals} played</small>}</span></button>)}
    {!open.length && <p className="note">No public games right now.</p>}
    {open.length > 5 && <button className="link" onClick={() => setAll(!all)}>{all ? "Show fewer" : `Show all ${open.length}`}</button>}
    {!store.readOnly && <button className="b blue full" onClick={onCreate}>Create a stand-alone game</button>}
    <details><summary>Have an invite code?</summary><form className="row code" onSubmit={(e) => { e.preventDefault(); onCode(code.trim().toUpperCase()) }}>
      <input id="code" aria-label="Invite code" value={code} maxLength={6} autoCapitalize="characters" autoComplete="off" placeholder="6 letters and numbers" onChange={(e) => setCode(e.target.value)} /><button className="b slate" disabled={code.trim().length !== 6}>Open</button></form></details>
  </section>
}
// Games you are part-way through come first, then ones you haven't tried, then finished ones.
const rankOf = ({ t, played }) => (played == null ? 1 : played < t.deals ? 2 : 0)

export function CreateGame({ name, onCreate, onBack }) {
  const [title, setTitle] = useState(""), [deals, setDeals] = useState("24"), [stack, setStack] = useState(FULL), [pub, setPub] = useState(false), [show, setShow] = useState(true), [msg, setMsg] = useState(""), [busy, setBusy] = useState(false)
  const n = Number(deals), ok = Number.isInteger(n) && n >= MIN_DEALS && n <= MAX_DEALS, short = ok && n % GAME_SEATS
  const create = async () => {
    setBusy(true); setMsg("")
    try { await onCreate({ name: title.trim() || `${name.trim()}'s game`, deals: n, stack, public: pub, reveal: show }) } catch (e) { setMsg("Couldn't create it: " + (e.message || e.code || "no connection")); setBusy(false) }
  }
  return <Page onBack={onBack}><h2>Create a stand-alone game</h2>
    <label className="field">Name<input id="gtitle" value={title} maxLength={40} placeholder={`${name.trim()}'s game`} onChange={(e) => setTitle(e.target.value)} /></label>
    <div className="pick"><span>Deals</span>{[12, 24, 36, 60].map((v) => <button key={v} className={"chip " + (v === n ? "on" : "")} aria-pressed={v === n} onClick={() => setDeals(String(v))}>{v}</button>)}
      <input id="deals" className="num" aria-label="Number of deals" type="number" inputMode="numeric" min={MIN_DEALS} max={MAX_DEALS} value={deals} onChange={(e) => setDeals(e.target.value)} /></div>
    <p className={ok ? "note" : "bad"}>{ok ? `${orbitsText({ deals: n })}. Stacks reset each orbit.${short ? " The short orbit counts for less in the final score." : ""}` : `Pick a whole number from ${MIN_DEALS} to ${MAX_DEALS}.`}</p>
    <Stacks val={stack} set={setStack} />
    <div className="formats" role="radiogroup" aria-label="Who can play">{[[false, "Invite only", "Only people you send the link or code to will see it."], [true, "Public", "Listed on the front page for anyone to play."]].map(([v, l, d]) => <button key={l} role="radio" aria-checked={v === pub} className={v === pub ? "on" : ""} onClick={() => setPub(v)}><b>{l}</b><small>{d}</small></button>)}</div>
    <label className="check"><input type="checkbox" checked={show} onChange={(e) => setShow(e.target.checked)} /> Show each bot's player type during play</label>
    <button className="b green full" disabled={busy || !ok} onClick={create}>{busy ? "Creating…" : "Create game"}</button>{msg && <p className="bad" role="alert">{msg}</p>}</Page>
}
