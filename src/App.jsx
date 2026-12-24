import { useCallback, useEffect, useState } from "react"
import { SCHEDULED } from "./schedule.js"
import { sharedStore, localStore, box, myId } from "./store/index.js"
import { openSeats, FORMATS, BOTS } from "./engine/tournament.js"
import Lobby from "./ui/Lobby.jsx"
import Live from "./ui/Live.jsx"
import Play from "./ui/Play.jsx"
import Definitions from "./ui/Definitions.jsx"
import Stats from "./ui/Stats.jsx"
import Coach from "./ui/Coach.jsx"
import PracticeSetup from "./ui/Practice.jsx"
import { PlayerTypes } from "./ui/PlayerTag.jsx"
import { sendStats } from "./store/stats.js"
import Admin from "./ui/Admin.jsx"

const newId = () => "t" + Math.random().toString(36).slice(2, 9)
const newSeed = () => Math.random().toString(36).slice(2) + Date.now().toString(36)

function Solo({ game, onExit, onFinish }) {
  const [data, setData] = useState(() => localStore.read(game.t.id))
  useEffect(() => localStore.watch(game.t.id, setData), [game])
  return <PlayerTypes names={Object.values(data.slots).map((s) => s.name)}><Play t={game.t} data={data} store={localStore} me={game.me} onExit={onExit} onFinish={(r) => onFinish(game.t, r, game.me)} /></PlayerTypes>
}

export default function App() {
  const [name, setNameRaw] = useState(() => box.get("dp.name", "")), [history, setHistory] = useState(() => box.get("dp.history", []))
  const [store, setStore] = useState(null), [listed, setListed] = useState([]), [view, setView] = useState({ v: "lobby" }), [solo, setSolo] = useState(() => box.get("dp.solo")), [drill, setDrill] = useState(() => box.get("dp.practice"))
  const setName = (n) => { setNameRaw(n); box.set("dp.name", n) }
  useEffect(() => { let on = true; sharedStore().then((s) => on && setStore(s)); return () => { on = false } }, [])
  useEffect(() => { sendStats() }, []) // anything left over from last time
  useEffect(() => (store ? store.list(setListed, () => {}) : undefined), [store])
  const live = [...SCHEDULED, ...listed.filter((t) => !SCHEDULED.some((s) => s.id === t.id) && FORMATS[t.format])].map((t) => ({ ...t, live: true }))

  // A link ending in #<tournament id> opens that tournament.
  const go = (v) => { setView(v); try { if (v.t) location.hash = v.t.id; else if (location.hash) location.hash = "lobby" } catch { /* framed */ } scrollTo(0, 0) }
  const hash = location.hash.slice(1), linked = view.v === "lobby" && !view.seen && hash && live.find((t) => t.id === hash)
  useEffect(() => { if (linked && store && name.trim()) setView({ v: "live", t: linked }) }, [!!linked, !!store]) // eslint-disable-line
  const lobby = () => go({ v: "lobby", seen: true })

  const startSolo = (opt) => {
    if (solo) localStore.drop(solo.t.id)
    const t = { id: newId(), seed: newSeed(), name: "", live: false, bots: BOTS, ...opt }, me = openSeats(t, {})[0]
    localStore.save(t); localStore.claim(t.id, me, { name: name.trim(), pid: "me", from: 0 })
    const game = { t, me }; box.set("dp.solo", game); setSolo(game); go({ v: "solo" })
  }
  // One practice game is kept beside the ordinary game against bots.
  const startPractice = (known) => {
    if (drill) localStore.drop(drill.t.id)
    const t = { id: newId(), seed: newSeed(), name: "Practice", live: false, bots: BOTS, format: "practice", stack: 1000, known }
    localStore.save(t); localStore.claim(t.id, 0, { name: name.trim(), pid: "me", from: 0 })
    const game = { t, me: 0 }; box.set("dp.practice", game); setDrill(game); go({ v: "drill" })
  }
  const endPractice = useCallback(() => { box.del("dp.practice"); setDrill((d) => (d && !d.over ? { ...d, over: true } : d)) }, [])
  const finish = useCallback((t, r, me) => {
    const mine = r.standings.find((x) => x.id === me); if (!mine) return
    const h = box.get("dp.history", []); if (h.some((x) => x.id === t.id)) return
    const next = [{ id: t.id, name: t.name || FORMATS[t.format].name + " vs bots", date: Date.now(), place: mine.place, of: r.players.length, pct: mine.pct }, ...h].slice(0, 100)
    box.set("dp.history", next); setHistory(next)
    if (!t.live) { box.del("dp.solo"); setSolo((s) => (s ? { ...s, over: true } : s)) }
  }, [])

  if (view.v === "defs") return <Definitions onBack={lobby} />
  if (view.v === "coach") return <Coach name={name} onBack={lobby} onStats={() => go({ v: "stats" })} onPractice={() => go({ v: "practice" })} />
  if (view.v === "practice") return <PracticeSetup name={name} onBack={lobby} onStart={startPractice} saved={drill && !drill.over} onResume={() => go({ v: "drill" })} />
  if (view.v === "drill" && drill) return <Solo key={drill.t.id} game={drill} onFinish={endPractice} onExit={lobby} />
  if (view.v === "stats") return <Stats name={name} onBack={lobby} />
  if (view.v === "admin") return <Admin store={store} onBack={lobby} />
  if (view.v === "solo" && solo) return <Solo key={solo.t.id} game={solo} onFinish={finish} onExit={lobby} />
  if (view.v === "live" && store) return <Live key={view.t.id} t={view.t} store={store} pid={myId(store)} name={name} onFinish={finish} onExit={lobby} />
  return <Lobby name={name} setName={setName} history={history} store={store} live={live} saved={solo && !solo.over ? solo.t : null} onResume={() => go({ v: "solo" })} onSolo={startSolo}
    onOpen={(t) => go({ v: "live", t })} onDefs={() => go({ v: "defs" })} onStats={() => go({ v: "stats" })} onPractice={() => go({ v: "practice" })} onCoach={() => go({ v: "coach" })} onAdmin={() => go({ v: "admin" })}
    onCreate={async (o) => { const t = { id: newId(), seed: newSeed(), by: name.trim(), bots: BOTS, ...o }; await store.create(t); go({ v: "live", t: { ...t, live: true } }) }} />
}
