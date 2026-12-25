import { useCallback, useEffect, useRef, useState } from "react"
import { official } from "./schedule.js"
import { sharedStore, localStore, box, whoAmI } from "./store/index.js"
import { isGame, isCode, makeGame, newCode } from "./engine/games.js"
import { openSeats, FORMATS, BOTS, BB, FULL, IMPS, WIN_BONUS } from "./engine/tournament.js"
import Lobby from "./ui/Lobby.jsx"
import Live from "./ui/Live.jsx"
import Play from "./ui/Play.jsx"
import Game from "./ui/Game.jsx"
import { CreateGame } from "./ui/Games.jsx"
import About from "./ui/About.jsx"
import Admin from "./ui/Admin.jsx"
import Account from "./ui/Account.jsx"
import Stats from "./ui/Stats.jsx"
import Coach from "./ui/Coach.jsx"
import PracticeSetup from "./ui/Practice.jsx"
import Masterpoints from "./ui/Masterpoints.jsx"
import Ratings from "./ui/Ratings.jsx"
import { PlayerTypes } from "./ui/PlayerTag.jsx"
import { sendStats } from "./store/stats.js"
import { Page, useNow } from "./ui/bits.jsx"

const newId = () => "t" + Math.random().toString(36).slice(2, 9)
const newSeed = () => Math.random().toString(36).slice(2) + Date.now().toString(36)

function Solo({ game, onExit, onFinish }) {
  const [data, setData] = useState(() => localStore.read(game.t.id))
  useEffect(() => localStore.watch(game.t.id, setData), [game])
  return <PlayerTypes names={Object.values(data.slots).map((s) => s.name)}><Play t={game.t} data={data} store={localStore} me={game.me} onExit={onExit} onFinish={(r) => onFinish(game.t, r, game.me)} /></PlayerTypes>
}

export default function App() {
  const [guest, setGuest] = useState(() => box.get("dp.name", "")), [acct, setAcct] = useState(null), [history, setHistory] = useState(() => box.get("dp.history", []))
  const [store, setStore] = useState(null), [listed, setListed] = useState([]), [view, setView] = useState(() => ({ v: location.hash === "#about" ? "about" : "lobby" })), [solo, setSolo] = useState(() => box.get("dp.solo")), [drill, setDrill] = useState(() => box.get("dp.practice"))
  const setName = (n) => { setGuest(n); box.set("dp.name", n) }
  const name = acct?.name || guest, who = whoAmI(store, acct, name) // signed in, the username is the account's
  useEffect(() => { let on = true; sharedStore().then((s) => on && setStore(s)); return () => { on = false } }, [])
  useEffect(() => store?.auth?.watch(setAcct), [store])
  useEffect(() => { sendStats() }, [acct?.name]) // anything left over from last time, or refused until its owner signed in
  useEffect(() => (store ? store.list(setListed, () => {}) : undefined), [store])
  const events = official(useNow(60000))
  const live = [...events.map((t) => ({ ...t, official: true })), ...listed.filter((t) => !events.some((s) => s.id === t.id) && FORMATS[t.format])].map((t) => ({ ...t, live: true }))

  // A link ending in #<tournament id> opens that tournament, and #about the page that explains the format.
  const go = (v) => { setView(v); try { if (v.t) location.hash = v.t.id; else if (v.v === "about") location.hash = "about"; else if (location.hash) location.hash = "lobby" } catch { /* framed */ } scrollTo(0, 0) }
  const hash = location.hash.slice(1), linked = view.v === "lobby" && !view.seen && hash && live.find((t) => t.id === hash)
  useEffect(() => { if (linked && store && name.trim()) setView({ v: "live", t: linked }) }, [!!linked, !!store]) // eslint-disable-line
  const lobby = () => go({ v: "lobby", seen: true }), account = () => go({ v: "account", from: view })
  const back = () => (view.from ? go(view.from) : lobby()) // to the page this one was opened from

  // Stand-alone games. This browser remembers the ones it has joined, so invite-only games stay on its list.
  const [myGames, setMyGames] = useState(() => box.get("dp.games", {})), [notice, setNotice] = useState("")
  const mineToo = Object.values(myGames).map((x) => x.t).filter((t) => isGame(t) && !listed.some((l) => l.id === t.id))
  const games = [...listed.filter((t) => isGame(t) && (t.public || myGames[t.id])), ...mineToo]
  const keepGame = useCallback((t, played) => setMyGames((m) => {
    const next = Object.fromEntries(Object.entries({ ...m, [t.id]: { t, played } }).sort((a, b) => b[1].t.startAt - a[1].t.startAt).slice(0, 40)); box.set("dp.games", next); return next
  }), [])
  const here = useRef(""); here.current = view.v === "game" ? view.t.id : ""
  const openGame = (t) => { here.current = t.id; setNotice(""); go({ v: "game", t }) }
  const [opening, setOpening] = useState(() => isCode(location.hash.slice(1)))
  const openCode = async (code) => {
    let t = null
    try { t = isCode(code) ? await store.get(code) : null } catch { setOpening(false); return setNotice("Couldn't look up that game. Check your connection and try again.") }
    setOpening(false)
    if (isGame(t)) openGame(t); else setNotice(`There's no game with the code ${code}.`)
  }
  useEffect(() => {
    if (!store) return
    const open = () => { const c = location.hash.slice(1); if (isCode(c) && here.current !== c) { setOpening(true); openCode(c) } }
    open(); addEventListener("hashchange", open); return () => removeEventListener("hashchange", open)
  }, [store]) // eslint-disable-line

  const startSolo = (opt) => {
    if (solo) localStore.drop(solo.t.id)
    const t = { id: newId(), seed: newSeed(), name: "", live: false, bots: BOTS, bb: BB, imps: IMPS, win: WIN_BONUS, ...opt }, me = openSeats(t, {})[0]
    localStore.save(t); localStore.claim(t.id, me, { name: name.trim(), pid: "me", from: 0 })
    const game = { t, me }; box.set("dp.solo", game); setSolo(game); go({ v: "solo" })
  }
  // One practice game is kept beside the ordinary game against bots.
  const startPractice = (known, habits) => { // habits: enough hands to show the player what the bots know
    if (drill) localStore.drop(drill.t.id)
    const t = { id: newId(), seed: newSeed(), name: "Practice", live: false, bots: BOTS, bb: BB, imps: IMPS, win: WIN_BONUS, format: "practice", stack: FULL, known, habits }
    localStore.save(t); localStore.claim(t.id, 0, { name: name.trim(), pid: "me", from: 0 })
    const game = { t, me: 0 }; box.set("dp.practice", game); setDrill(game); go({ v: "drill" })
  }
  const endPractice = useCallback(() => { box.del("dp.practice"); setDrill((d) => (d && !d.over ? { ...d, over: true } : d)) }, [])
  const finish = useCallback((t, r, me) => {
    const mine = r.standings.find((x) => x.id === me); if (!mine) return
    const h = box.get("dp.history", []); if (h.some((x) => x.id === t.id)) return
    const next = [{ id: t.id, name: t.name || FORMATS[t.format].name + " vs bots", date: Date.now(), place: mine.place, of: r.players.length, pct: mine.pct, imps: mine.imps, pts: mine.pts, main: mine.main }, ...h].slice(0, 100)
    box.set("dp.history", next); setHistory(next)
    if (!t.live) { box.del("dp.solo"); setSolo((s) => (s ? { ...s, over: true } : s)) }
  }, [])

  if (view.v === "about") return <About onBack={lobby} onMasterpoints={() => go({ v: "masterpoints", from: view })} />
  if (view.v === "coach") return <Coach name={name} onBack={lobby} onStats={() => go({ v: "stats", from: view })} onPractice={() => go({ v: "practice", from: view })} />
  if (view.v === "practice") return <PracticeSetup name={name} onBack={back} onStart={startPractice} saved={drill && !drill.over} onResume={() => go({ v: "drill" })} />
  if (view.v === "drill" && drill) return <Solo key={drill.t.id} game={drill} onFinish={endPractice} onExit={lobby} />
  if (view.v === "admin") return <Admin store={store} onBack={lobby} />
  if (view.v === "masterpoints") return <Masterpoints store={store} acct={acct} onAccount={store?.auth && account} onBack={back} />
  if (view.v === "ratings") return <Ratings store={store} acct={acct} onAccount={store?.auth && account} onBack={back} />
  if (view.v === "stats") return <Stats name={name} onBack={back} />
  if (view.v === "account" && store?.auth) return <Account auth={store.auth} acct={acct} guest={guest} onBack={back} />
  if (view.v === "solo" && solo) return <Solo key={solo.t.id} game={solo} onFinish={finish} onExit={lobby} />
  if (view.v === "live" && store) return <Live key={view.t.id} t={view.t} store={store} who={who} onFinish={finish} onExit={lobby} onAccount={account} />
  if (view.v === "game" && store) return <Game key={view.t.id} t={view.t} store={store} who={who} setName={setName} onProgress={keepGame} onExit={lobby} onAccount={account} />
  if (view.v === "newgame") return <CreateGame name={name} onBack={lobby} onCreate={async (o) => { const t = makeGame({ id: newCode(), seed: newSeed(), by: name.trim(), startAt: Date.now(), ...o }); await store.create(t); openGame(t) }} />
  if (opening) return <Page onBack={() => setOpening(false)}><p className="sub">Opening the game…</p></Page>
  return <Lobby games={games} myGames={myGames} onGame={openGame} onNewGame={() => go({ v: "newgame" })} onCode={openCode} notice={notice} name={name} setName={setName} history={history} store={store} live={live} saved={solo && !solo.over ? solo.t : null} onResume={() => go({ v: "solo" })} onSolo={startSolo}
    acct={acct} onAccount={store?.auth && account}
    onOpen={(t) => go({ v: "live", t })} onAbout={() => go({ v: "about" })} onStats={() => go({ v: "stats" })} onMasterpoints={() => go({ v: "masterpoints" })} onRatings={() => go({ v: "ratings" })} onPractice={() => go({ v: "practice" })} onCoach={() => go({ v: "coach" })} onAdmin={() => go({ v: "admin" })}
    onCreate={async (o) => { const t = { id: newId(), seed: newSeed(), by: name.trim(), bots: BOTS, bb: BB, imps: IMPS, win: WIN_BONUS, ...o }; await store.create(t); go({ v: "live", t: { ...t, live: true } }) }} />
}
