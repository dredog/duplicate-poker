import { bbOf } from "../engine/tournament.js"
import { useCallback, useEffect, useMemo, useRef, useState } from "react"
import { createOrbit, startHand, act, seatName } from "../engine/orbit.js"
import { decide } from "../engine/bots.js"
import { typeName } from "../engine/profiles.js"
import { replay, gameSpec, scoreGame, gameStats, mySeatIn, dealsInOrbit, mergeLog } from "../engine/games.js"
import { seatOf } from "../store/index.js"
import { saveStats } from "../store/stats.js"
import { PlayerTypes, useTypeName } from "./PlayerTag.jsx"
import { HandSheet, BoardRow, Net, PastHands, myOrbit } from "./Hands.jsx"
import Table, { BetControls } from "./Table.jsx"
import { orbitsText } from "./Games.jsx"
import { ScoreHeads, ScoreCells } from "./Standings.jsx"
import { OrbitScore, OrbitCell } from "./Score.jsx"
import { Page, Back, playDing, playChips, signed, tone, ord, useHeld, NextUp, PAUSE, pct, mpText, impText, onImps, mainText, leadText, leadTone } from "./bits.jsx"

const why = (e) => e.message || e.code || "no connection"

// One stand-alone game: its front page, the table, and how each orbit compared.
const keyOf = (pid) => pid.replace(/[^\w-]/g, "_")
export default function Game({ t, store, who, setName, onExit, onProgress, onAccount }) {
  const [data, setData] = useState(null), [err, setErr] = useState(""), [busy, setBusy] = useState(false), [view, setView] = useState({ v: "home" }), [round, setRound] = useState(0), [taken, setTaken] = useState(false), [lost, setLost] = useState(false)
  // A seat taken before signing in is still this player's, so look for any of their ids.
  const keys = who.pids.map(keyOf), me = keys.find((k) => data?.slots[k]) || keyOf(who.pid)
  useEffect(() => store.watch(t.id, (d) => { setLost(false); setData(d) }, () => setLost(true)), [t.id, store])

  // Actions not yet on the server. Each log holds the whole orbit so far, so sending the newest one is enough.
  const mine = useRef({}), sending = useRef(false), alive = useRef(true), [unsaved, setUnsaved] = useState(false)
  useEffect(() => { alive.current = true; return () => { alive.current = false } }, [])
  const flush = useCallback(async () => {
    if (sending.current) return
    sending.current = true; let fails = 0
    for (;;) {
      const next = Object.entries(mine.current).find(([, x]) => !x.saved); if (!next) break
      const [key, x] = next, log = x.log
      try {
        const ok = await store.extend(t.id, me, key, log); fails = 0
        if (!ok) { delete mine.current[key]; if (alive.current) { setErr("This game is open somewhere else and was played on there, so the table was reloaded."); setRound((r) => r + 1) } }
        else if (x.log === log) x.saved = true
        if (alive.current) setUnsaved(false)
      } catch { if (alive.current) setUnsaved(true); if (++fails > 40) break; await new Promise((r) => setTimeout(r, Math.min(15000, 1500 * fails))) }
    }
    sending.current = false
  }, [store, t.id, me])
  const save = useCallback((o, log) => { mine.current["o" + o] = { log, saved: false }; flush() }, [flush])

  // What the server has, plus anything of mine that is still on its way.
  const logs = useMemo(() => {
    if (!data) return {}
    const own = { ...data.logs[me] }
    for (const k in mine.current) if (mergeLog(own[k], mine.current[k].log) === "write") own[k] = mine.current[k].log
    return { ...data.logs, [me]: own }
  }, [data, view, round, me])
  const cache = useRef({}), res = useMemo(() => (data ? scoreGame(t, data.slots, logs, cache.current) : null), [t, data, logs])
  const my = res?.players.find((p) => p.key === me), played = my?.played
  useEffect(() => { if (played != null) onProgress(t, played) }, [played]) // eslint-disable-line

  const scored = my?.scores.filter(Boolean).length
  useEffect(() => { if (my?.ended) saveStats(gameStats(t, my, Date.now(), res.players)) }, [my?.ended, scored]) // eslint-disable-line

  if (!data) return <Page onBack={onExit}><h2>{t.name}</h2><p className="sub">{err || (lost ? "The game can't be reached yet. Still trying." : "Loading…")}</p></Page>
  const warn = (err || unsaved) && <div className="banner bad" role="alert">{unsaved ? "Your last actions aren't saved yet. Still trying, so keep this page open." : err}</div>
  const home = () => { setView({ v: "home" }); scrollTo(0, 0) }, play = () => { setErr(""); setView({ v: "play", o: my?.ended || 0 }) }
  const start = async () => {
    if (!who.name) return setErr("Enter a username first.")
    setBusy(true); setErr(""); setTaken(false)
    try { if (!who.uid && await store.auth?.taken(who.name)) setTaken(true); else if (await store.claim(t.id, me, { ...seatOf(who), from: 0, at: Date.now() })) play(); else setErr("Couldn't join. Try again.") } catch (e) { setErr("Couldn't join: " + why(e)) }
    setBusy(false)
  }

  // The orbit is fixed when play starts: the last board is saved, and so counted, before its result has been read.
  if (view.v === "play" && my) {
    const o = view.o
    return <GameTable key={o + "|" + round} t={t} o={o} past={() => Array.from({ length: o }, (_, i) => gameOrbit(res, my, i))} reveal={t.reveal || my.done} log={logs[me]?.["o" + o]} total={res.orbits} warn={warn} onSave={save} onExit={home} onDone={() => { setView({ v: "score", o, next: true }); scrollTo(0, 0) }} />
  }
  if (view.v === "score" && my && my.ended > view.o) return <GameScore t={t} res={res} me={my} o={view.o} warn={warn} onBack={home} onNext={view.next ? (my.done ? home : play) : null} />

  return <Page wide onBack={onExit} back="Back to the lobby">
    <div className="over">Stand-alone game · {t.public ? "public" : "invite only"}</div><h2>{t.name}</h2>
    <p className="sub">{t.deals} deals: {orbitsText(t)}. {t.stack / bbOf(t)} big blinds, reset each orbit.</p>{warn}
    {my?.done && <div className="big">{my.pct != null ? <><b className={onImps(my) ? leadTone(my) : ""}>{mainText(my)}</b><span>{onImps(my) ? "in total" : "overall score"}. {ord(my.place)} of {res.finished} who {res.finished === 1 ? "has" : "have"} finished. This can move as more people play.</span>{onImps(my) ? <p className="imp-line">{pct(my.pct)} of the possible matchpoints, {ord(my.pctPlace)} by matchpoints</p> : <p className={"imp-line " + tone(my.imps)}>{impText(my.imps)}, {ord(my.impPlace)} by IMPs</p>}</> : <span>You've played every deal. Your score appears when someone else plays these cards.</span>}</div>}
    {!my && !store.readOnly && <>{who.uid ? <p className="sub">Playing as <b className="hum">{who.name}</b></p> : <NameField first={who.name} setName={setName} />}
      {taken && <p className="bad" role="alert">{who.name} belongs to an account. If it's yours, <button className="link inline" onClick={onAccount}>sign in</button>. Otherwise pick another username.</p>}
      <button className="b green full" disabled={busy} onClick={start}>{busy ? "Joining…" : "Play"}</button><p className="note">Play at your own pace. You can leave and come back{who.uid ? " on any device you're signed in on" : " on this device"}.</p></>}
    {!my && store.readOnly && <p className="note">You can look here. To play, ask the owner to invite you as an Editor.</p>}
    {my && !my.done && <button className="b green full" onClick={play}>{my.played || my.runs.length ? `Continue: orbit ${my.ended + 1} of ${res.orbits}, ${my.played} of ${t.deals} deals played` : "Start playing"}</button>}
    {my?.ended > 0 && <><h3>Your orbits</h3><div className="formats">{my.scores.slice(0, my.ended).map((s, o) => <button key={o} onClick={() => { setView({ v: "score", o }); scrollTo(0, 0) }}><b>Orbit {o + 1}</b><span className={s ? (onImps(my) ? leadTone(s) : tone(s.pct - .5)) : ""}>{s ? (onImps(my) ? leadText(s) : `${mpText(s)} of ${s.of}`) : "no comparison yet"}</span></button>)}</div></>}
    <Invite t={t} />
    <h3>Players</h3>
    {res.players.length ? <PlayerTypes names={res.players.map((p) => p.name)}><Board res={res} me={me} t={t} /></PlayerTypes> : <p className="note">Nobody has played yet. Be the first.</p>}
    <h3>The bots at every table</h3>
    <ul className="names">{t.opponents.map((b, i) => <li key={i}>{b.name}{t.reveal || my?.done ? ` · ${typeName(b.type)}` : ""}</li>)}</ul>
  </Page>
}

function Board({ res, me, t }) {
  return <table className="stand"><thead><tr><th>#</th><th className="l">Player</th><ScoreHeads main={res.players[0]?.main} /><th>vs field</th></tr></thead>
    <tbody>{res.players.map((p) => <tr key={p.key} className={(p.key === me ? "me " : "") + (p.done ? "" : "below")}><td>{p.pct != null && p.place ? p.place : ""}</td>
      <td className="l">{p.key === me ? "You" : p.name}<TypeTag name={p.name} />{!p.done && <em className="tag">{p.played} of {t.deals} played</em>}</td>
      <ScoreCells r={p} show={p.pct != null} /><td className={tone(p.diff)}>{p.pct != null ? signed(p.diff, 1) + " bb" : "–"}</td></tr>)}</tbody></table>
}

const TypeTag = ({ name }) => { const type = useTypeName(name); return type ? <em className="tag human">{type}</em> : null }

// who.name is trimmed, so the box keeps its own text while someone types a space.
function NameField({ first, setName }) {
  const [v, set] = useState(first)
  return <label className="field">Username<input id="gname" value={v} maxLength={18} autoComplete="nickname" onChange={(e) => { set(e.target.value); setName(e.target.value) }} /></label>
}

function Invite({ t }) {
  const [said, setSaid] = useState(""), link = __CLAUDE_PAGE__ ? "" : location.origin + location.pathname + "#" + t.id
  const share = async () => {
    const text = link || t.id
    try {
      if (link && navigator.share && matchMedia("(pointer: coarse)").matches) { await navigator.share({ title: t.name, text: `Play the same cards as me in ${t.name}`, url: link }); return }
      await navigator.clipboard.writeText(text); setSaid("Copied")
    } catch (e) { if (e.name !== "AbortError") setSaid("Copy this: " + text) }
  }
  return <div className="where"><b>Invite others</b><br />Code <b className="hum">{t.id}</b> <button className="chip" onClick={share}>{link ? "Share the link" : "Copy the code"}</button>{said && <div className="note" role="status">{said}</div>}</div>
}

// The table for one orbit. Nobody else is waiting, so there is no clock.
function GameTable({ t, o, past, reveal, log, total, warn, onSave, onExit, onDone }) {
  const run = useRef(null), [, bump] = useState(0), redraw = () => bump((n) => n + 1), [fast, setFast] = useState(false)
  if (!run.current) run.current = { st: log ? replay(t, o, log) : createOrbit(gameSpec(t, o)), log: log || "" }
  const R = run.current, st = R.st, me = mySeatIn(st), over = st.phase === "handOver", h = st.last, busted = !st.done && st.start[me] <= 0
  const myTurn = st.phase === "play" && st.toAct === me
  const shown = useHeld(over ? "h" + st.hand : "", PAUSE)
  const take = (a) => { if (st.phase !== "play") return; act(st, a); R.log += a + "," }
  const move = (a) => { if (st.phase !== "play" || st.toAct !== me) return; take(a); onSave(o, R.log); redraw() }

  useEffect(() => {
    if (st.done) { onDone(); return }
    if (over) {
      onSave(o, R.log)
      if (!busted && !shown) return
      const i = setTimeout(() => { setFast(false); if (st.phase === "handOver") startHand(st); redraw() }, 40); return () => clearTimeout(i)
    }
    if (myTurn) return
    const k = st.hand + "_" + st.k
    const i = setTimeout(() => { if (st.phase === "play" && st.toAct !== me && st.hand + "_" + st.k === k) take(decide(st)); redraw() }, fast || busted ? 0 : st.folded[me] ? 170 : 430)
    return () => clearTimeout(i)
  })
  useEffect(() => { if (myTurn) playDing() }, [myTurn, st.hand, st.k])
  const wonIt = over && h.wins[me] > 0
  useEffect(() => { if (wonIt) playChips() }, [wonIt])
  if (st.done) return null

  const hands = st.spec.hands, net = st.chips[me] + (st.phase === "play" ? st.total[me] : 0) - st.spec.stack
  return <div className="play"><div className="top"><header className="bar"><Back onBack={onExit} label="Back to the game" /><span>{t.name}</span></header>
    <div className="info"><span>Orbit {o + 1}/{total} · Board {st.hand + 1}/{hands}</span><span>This orbit <b className={tone(net)}>{signed(net)}</b></span>
      <PastHands orbits={() => [...past(), myOrbit(st, o, 0, "me")]} any={o > 0 || st.results.length > 0} reveal={reveal} turn={myTurn} /></div></div>
    {warn}
    <Table st={st} me={me} auto={{}} reveal={t.reveal} />
    <div className="dock">
      {over ? <div className="result"><div><b>{h.winners.map((w) => (w === me ? "You" : st.spec.seats[w].name)).join(" and ") || "Nobody"}</b> {h.winners.length > 1 ? "split" : h.winners[0] === me ? "win" : "wins"} {h.pot}{h.showdown ? `. Best hand: ${h.names[h.winners[0]].toLowerCase()}` : ""}</div>
        <div className={"net " + tone(h.net[me])}>{signed(h.net[me])} this board</div>
        {!busted && <NextUp key={st.hand} last={st.hand + 1 >= hands} />}</div>
        : myTurn ? <BetControls st={st} onAct={move} left={null} />
          : busted ? <p className="sub">You're out of chips for this orbit.</p>
            : st.folded[me] && !fast ? <button className="b slate" onClick={() => setFast(true)}>Skip to the result</button> : <p className="sub"> </p>}
    </div></div>
}

// Everyone's tables in an orbit I've finished, mine first, in the form Hands.jsx reads.
const gameOrbit = (res, me, o) => ({ n: o + 1, first: 0, seat: mySeatIn(me.runs[o]), tables: [me, ...res.players.filter((p) => p !== me && p.ended > o)].map((p) => {
  const st = p.runs[o], name = p === me ? "You" : p.name
  return { key: p.key, label: p === me ? "Your table" : `${name}'s table`, spec: st.spec, results: st.results, names: st.spec.seats.map((x) => (x.human ? name : x.name)) }
}) })

// How my orbit compared. Only shown for orbits I've played, so it can't give away cards still to come.
function GameScore({ t, res, me, o, warn, onBack, onNext }) {
  const s = me.scores[o], st = me.runs[o], seat = mySeatIn(st), stack = t.stack
  const rows = res.players.filter((p) => p.ended > o).map((p) => ({ key: p.key, name: p.key === me.key ? "You" : p.name, st: p.runs[o], chips: p.runs[o].chips[seat], s: p.scores[o] })).sort((a, b) => b.chips - a.chips)
  const mine = rows.find((r) => r.key === me.key), others = rows.filter((r) => r !== mine), cols = others.slice(0, 4)
  const [open, setOpen] = useState(null), { tables } = gameOrbit(res, me, o)
  const field = (i) => others.reduce((a, r) => a + r.st.results[i].net[seat], 0) / others.length
  return <Page wide onBack={onBack} back="Back to the game">
    <div className="over">{t.name}</div><h2>Orbit {o + 1} of {res.orbits}</h2>{warn}
    {s ? <OrbitScore s={s} imps={onImps(me)} />
      : <div className="big"><b className={tone(mine.chips - stack)}>{signed((mine.chips - stack) / bbOf(t), 1)} bb</b><span>You're the first to play these cards. Your score appears when someone else does.</span></div>}
    {others.length > 0 && <><h3>Full standings</h3><PlayerTypes names={res.players.map((p) => p.name)}><Board res={res} me={me.key} t={t} /></PlayerTypes></>}
    {others.length > 0 && <><h3>Same seat, same cards, same bots</h3>
      <ul className="same">{rows.map((r) => <li key={r.key} className={r === mine ? "me" : ""}><span>{r.name}</span><span className="chips">{r.chips.toLocaleString("en-US")}<small className={tone(r.chips - stack)}>{signed((r.chips - stack) / bbOf(t), 1)} bb</small></span>{r.s && <OrbitCell s={r.s} imps={onImps(me)} />}</li>)}</ul></>}
    <h3>Board by board, in chips</h3>
    <p className="note">Tap a board to see how {others.length ? "everyone" : "you"} played it.</p>
    <div className="scroll"><table className="boards"><thead><tr><th>Your cards</th><th>Seat</th><th>You</th>{others.length > 1 && <th>Average</th>}{cols.map((r) => <th key={r.key}>{r.name}</th>)}</tr></thead>
      <tbody>{st.results.map((h, i) => <BoardRow key={i} i={i} cards={h.hole[seat]} onOpen={setOpen}><td>{seatName((seat - h.btn + st.n) % st.n, st.n)}</td>
        <Net h={h} seat={seat} />{others.length > 1 && <td className={tone(field(i))}>{signed(field(i))}</td>}{cols.map((r) => <Net key={r.key} h={r.st.results[i]} seat={seat} />)}</BoardRow>)}</tbody></table></div>
    {open != null && <HandSheet tables={tables} board={open} setBoard={setOpen} seat={seat} title={`Orbit ${o + 1}`} reveal={t.reveal || me.done} />}
    {dealsInOrbit(t, o) < st.n && <p className="note">This orbit has {dealsInOrbit(t, o)} {dealsInOrbit(t, o) === 1 ? "deal" : "deals"} instead of {st.n}, so it {onImps(me) ? "counts for less in your matchpoint score" : "counts for less in your final score"}.</p>}
    {onNext && <button className="b green full stay" onClick={onNext}>{me.done ? "See the standings" : "Next orbit"}</button>}
  </Page>
}
