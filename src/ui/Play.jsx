import { useCallback, useEffect, useMemo, useRef, useState } from "react"
import { createOrbit, startHand, act } from "../engine/orbit.js"
import { compute, wholeField, runTable, isBot, botAct, applyLogged, actKey, maxMps, awayState, showsTypes, formatOf, tablesToMark, END } from "../engine/tournament.js"
import { saveResult } from "../engine/result.js"
import { statRecord, eventStats } from "../engine/stats.js"
import { playerCoach } from "../engine/coach.js"
import { saveStats } from "../store/stats.js"
import { AWARDS } from "../awards.data.js"
import { eventAwards } from "../engine/masterpoints.js"
import Rank, { StyleNote } from "./Rank.jsx"
import Table, { BetControls } from "./Table.jsx"
import Score from "./Score.jsx"
import { LookBack, PastHands, myOrbit, scoredOrbit } from "./Hands.jsx"
import Standings, { cutLines } from "./Standings.jsx"
import { Swings } from "./Coach.jsx"
import { Plans, PracticeEnd } from "./Practice.jsx"
import { Page, Back, playDing, playChips, signed, tone, ord, pct, mpNum, impText, useNow, useHeld, NextUp, PAUSE, onImps, leadText, leadTone } from "./bits.jsx"

// Seconds. GRACE is how long others wait before they act for a page that is gone: the clock, plus the time that page may
// need to show the end of the last board, the pause after it and the bots' moves.
const CLOCK = 30, GRACE = 55, BREAK = 25
const findTable = (orb, me) => orb.tables.findIndex((x) => x.spec.seats.some((s) => s.id === me))

export default function Play({ t, data, store, me, onExit, onFinish }) {
  const F = formatOf(t), practice = t.format === "practice", cache = useRef({}), [, bump] = useState(0), redraw = () => bump((n) => n + 1)
  const res = useMemo(() => compute(t, data.slots, data.logs, cache.current), [t, data])
  const slot = data.slots[me], people = Object.keys(data.slots).length, live = !!t.live
  const clocked = live && people > 1
  const [g, setG] = useState(() => (res.done ? res.orbits.length : Math.max(res.g, slot?.from || 0)))
  const run = useRef(null), fresh = useRef(true), [fast, setFast] = useState(false), [err, setErr] = useState("")
  const dataRef = useRef(data); dataRef.current = data
  const orb = g < res.orbits.length ? res.orbits[g] : res.current && res.g === g ? res.current : null
  const k = orb ? findTable(orb, me) : -1

  // Set up my table for this orbit. After a reload, jump straight to where the action is.
  const load = useCallback((jump) => {
    const { spec, key } = orb.tables[k]
    if (jump) { const r = runTable(spec, dataRef.current.logs[key] || {}, orb.startAuto); run.current = { g, key, st: r.st, auto: r.auto, outs: r.outs } }
    else run.current = { g, key, st: createOrbit(spec), auto: { ...orb.startAuto }, outs: {} }
  }, [orb, k, g])
  if (k >= 0 && run.current?.g !== g) { load(fresh.current && !res.orbits[g]); fresh.current = false }
  const told = useRef({})
  const R = k >= 0 ? run.current : null, st = R?.st, mySeat = st ? st.spec.seats.findIndex((s) => s.id === me) : -1
  const acts = R ? data.logs[R.key] || {} : {}, turn = st && st.phase === "play" ? st.spec.seats[st.toAct] : null
  const mineNow = !!turn && turn.id === me && !isBot(turn, R.auto) && acts[actKey(st)] === undefined

  const move = useCallback(async (v) => {
    const r = run.current
    if (r.st.phase !== "play" || r.st.spec.seats[r.st.toAct].id !== me) return
    const key = actKey(r.st)
    applyLogged(r.st, v, r.auto, r.outs); setErr(""); redraw()
    const ok = await store.act(t.id, r.key, key, v).catch((e) => { setErr("That action wasn't saved: " + (e.message || e.code || "no connection") + " Please try again."); return null })
    // Someone recorded a different action first, or it was not saved: go back to what the log says.
    if (ok !== true && run.current === r) { load(true); redraw() }
  }, [store, t.id, load, me])

  // Keep the table moving: bots, other people's saved actions, and the next board after a pause to see the result.
  const shown = useHeld(st?.phase === "handOver" ? `${R.key}h${st.hand}` : "", PAUSE)
  useEffect(() => {
    if (!st || st.done) return
    if (st.phase === "handOver") {
      if (st.last.start[mySeat] > 0 && !shown) return
      const h = st.hand, i = setTimeout(() => { setFast(false); if (st.hand === h) startHand(st); redraw() }, 60); return () => clearTimeout(i)
    }
    // The table can move between drawing and this effect, so read it afresh and check again when the timer fires.
    const who = st.spec.seats[st.toAct], bot = isBot(who, R.auto), key = actKey(st), v = acts[key]
    if (!bot && v === undefined) return
    const quiet = fast || st.start[mySeat] <= 0
    const i = setTimeout(() => {
      if (st.phase === "play" && actKey(st) === key) { if (bot) act(st, botAct(st, R.auto)); else applyLogged(st, v, R.auto, R.outs) }
      redraw()
    }, quiet ? 0 : st.folded[mySeat] ? 170 : 430)
    return () => clearTimeout(i)
  })
  useEffect(() => { if (mineNow) playDing() }, [mineNow, st?.hand, st?.k]) // eslint-disable-line
  const wonIt = st?.phase === "handOver" && st.last.wins[mySeat] > 0
  useEffect(() => { if (wonIt) playChips() }, [wonIt])

  // Caught up with the server after losing touch, for example in another app. If the table played on without me, go
  // straight to where it is now, as a reload would, instead of playing out everything that was missed.
  useEffect(() => {
    if (!live || !(data.syncs > 1) || g >= res.g + (res.done ? 0 : 1)) return
    const skip = () => { setFast(false); setErr("") }
    const cur = res.current, there = cur?.tables[findTable(cur, me)]?.run, gone = (r, outs, auto) => !!r && ((r.outs[me] || 0) > outs || (!!r.auto[me] && !auto))
    if (res.g > g + 1 || (res.g > g && (gone(there, 0, false)))) { skip(); fresh.current = true; run.current = null; setG(res.g); return }
    if (R && gone(orb.tables[k].run, R.outs[me] || 0, false)) { skip(); load(true); redraw() }
  }, [data.syncs]) // eslint-disable-line
  const [cutOff, setCutOff] = useState(false)
  useEffect(() => { if (!data.stale) return setCutOff(false); const i = setTimeout(() => setCutOff(true), 1500); return () => clearTimeout(i) }, [data.stale])

  // Shot clock. Each person's own page enforces it first; others step in only if that page is gone.
  const now = useNow(1000), since = useRef({ key: "", at: 0 }), seen = useRef({})
  const myKey = mineNow ? R.key + actKey(st) : ""
  if (since.current.key !== myKey) since.current = { key: myKey, at: Date.now() }
  const left = clocked && mineNow ? Math.max(0, CLOCK - Math.floor((now - since.current.at) / 1000)) : null
  useEffect(() => { if (left === 0 && mineNow) move(R.outs[me] ? "A" : "t") }, [left === 0]) // eslint-disable-line
  useEffect(() => {
    if (!clocked || !res.current || data.stale) return
    const keep = {}
    for (const x of res.current.tables) {
      const w = x.run.waiting; if (!w || w.id === me || (data.live && !data.live.includes(x.key))) continue
      const id = x.key + w.key, at = (keep[id] = seen.current[id] || now), extra = w.key.startsWith("h0_") ? 45 : 0
      if (now - at > (GRACE + extra) * 1000 + (me % 7) * 700) { keep[id] = now; store.act(t.id, x.key, w.key, x.run.outs[w.id] ? "A" : "t").catch(() => {}) }
    }
    seen.current = keep
  }, [now]) // eslint-disable-line
  // Tell the other tables when one has ended. Their pages follow only their own table.
  const marks = useRef({})
  useEffect(() => {
    if (!live || !data.live || data.stale) return
    for (const x of tablesToMark(res, data.logs, me, data.live)) {
      const at = (marks.current[x.key] = marks.current[x.key] || Date.now())
      if (Date.now() - at >= x.after) { marks.current[x.key] = Date.now(); store.act(t.id, x.key, END, x.mark).catch(() => {}) }
    }
  }, [now, data]) // eslint-disable-line

  // Score screen: move on by itself in a live game.
  const scored = !!(st?.done && res.orbits[g]), endAt = useRef(0)
  if (scored && !endAt.current) endAt.current = Date.now(); if (!scored) endAt.current = 0
  const wait = live && scored ? Math.max(0, BREAK - Math.floor((now - endAt.current) / 1000)) : null
  const next = useCallback(() => { setFast(false); setG((x) => x + 1) }, [])
  useEffect(() => { if (wait === 0) next() }, [wait === 0]) // eslint-disable-line

  // Player stats: saved when my table finishes an orbit, and again when the orbit is scored.
  const mineDone = !!res.current?.tables.some((x) => x.run.done && x.spec.seats.some((s) => s.id === me))
  useEffect(() => { if (slot && !practice) saveStats({ ...statRecord(t, res, me, Date.now()), coach: playerCoach(res, me) }) }, [res.orbits.length, mineDone, res.done]) // eslint-disable-line

  const ended = res.done && (g >= res.orbits.length || (k < 0 && !!res.players[me]?.out))
  useEffect(() => { if (res.done && (ended || res.players[me]?.out)) onFinish?.(res) }, [res.done, ended]) // eslint-disable-line

  // Whoever is here when it ends keeps the result with the tournament. Only the first one is stored.
  useEffect(() => { if (res.done) saveResult(store, t, res, dataRef.current.logs) }, [res.done]) // eslint-disable-line

  const reveal = showsTypes(t) || res.done
  const away = awayState(t, res, data.slots, me)
  const awayBar = away && <div className="banner" role="status">{away.back ? `You're back from orbit ${away.back + 1}. Until then a bot is playing your seat.`
    : <>Your clock ran out twice, so a bot is playing your seat{away.can ? " until you say you're back." : " for the rest of this last orbit."} {away.can && <button className="chip on" onClick={() => store.claim(t.id, me, { ...slot, back: res.g + 1 }).catch(() => setErr("Couldn't save that. Try again."))}>I'm back next orbit</button>}</>}</div>
  // Going back never gives up the seat, but in a clocked tournament the clock runs on, so a stray tap has to be confirmed.
  const ask = clocked && !res.done ? { title: "Leave the table?", yes: "Leave for now", no: "Stay", children: "Your seat stays yours, and you can come back from the lobby. Your clock keeps running while you're away, and if it runs out twice in an orbit a bot plays for you." } : null
  const bar = <header className="bar"><Back onBack={onExit} label="Back to the lobby" ask={ask} /><span>{t.name || F.name}</span></header>
  const lostBar = cutOff && <div className="banner" role="status">Reconnecting…</div>

  if (ended && practice) return <PracticeEnd res={res} me={me} t={t} onExit={onExit} />
  if (ended) return <Final res={res} slots={data.slots} me={me} t={t} F={F} onExit={onExit} />
  const outAt = res.players[me]?.out
  if (outAt && g > 0 && !(orb && k >= 0)) return <Page wide onBack={onExit} back="Back to the lobby">
    <h2>You finished {ord(outAt.place)} of {F.size}</h2><p className="sub">The final stage is still being played. This list updates by itself.</p><Standings rows={wholeField(res)} me={me} reveal={reveal} cuts={cutLines(F, res.stage)} /><LookBack orbits={res.orbits} me={me} reveal={reveal} /></Page>

  if (!orb || k < 0) return <Page wide onBack={onExit} back="Back to the lobby" ask={ask}>
    <h2>{slot?.from > res.g ? `You're in from orbit ${slot.from + 1}` : "Waiting for the other tables"}</h2>{lostBar}{awayBar}
    <Waiting res={res} me={me} live={data.live} /><Standings rows={wholeField(res)} me={me} cuts={cutLines(F, res.stage)} reveal={reveal} caption="Standings so far" /></Page>

  if (scored) {
    const o = res.orbits[g], lastOne = g === res.orbits.length - 1 && res.done, S = F.stages[o.stage], cutNow = o.orbit === S.orbits - 1 && F.stages[o.stage + 1]
    return <Page wide onBack={onExit} back="Back to the lobby" ask={ask}>{lostBar}{awayBar}<Score all={res} orb={o} me={me} t={{ ...t, stack: t.stack || 1000 }} format={F} reveal={reveal} next={next} left={wait} nextLabel={lastOne ? "See the final result" : cutNow ? (res.players[me].out ? "See how it ends" : `Start stage ${o.stage + 2}`) : "Next orbit"} />
      {t.habits && !lastOne && <Plans read={(res.orbits[g + 1] || res.current)?.read} title="What the bots are doing about you now" />}</Page>
  }
  if (st.done) return <Page wide onBack={onExit} back="Back to the lobby" ask={ask}><h2>Orbit done</h2>{lostBar}{awayBar}<p className="sub">You finished on {st.chips[mySeat]} chips. Scores come up when every table has played these boards.</p><Waiting res={res} me={me} live={data.live} /><LookBack orbits={res.orbits} now={myOrbit(st, g, k, me)} me={me} reveal={reveal} /></Page>

  const S = F.stages[orb.stage], net = st.chips[mySeat] + (st.phase === "play" ? st.total[mySeat] : 0) - st.spec.stack, prev = g > 0 ? res.orbits[g - 1]?.standings.find((r) => r.id === me) : null
  const over = st.phase === "handOver", h = st.last
  // Anyone at my table replaced by a bot during this orbit, told until the end of the board where I first see it.
  const gone = st.spec.seats.filter((s) => s.human && s.id !== me && R.auto[s.id] && !orb.startAuto[s.id])
  for (const s of gone) told.current[g + "|" + s.id] ??= st.hand
  const news = gone.filter((s) => told.current[g + "|" + s.id] === st.hand).map((s) => s.name)
  return <div className="play"><div className="top">{bar}
    <div className="info"><span>{F.stages.length > 1 && `Stage ${orb.stage + 1} · `}Orbit {orb.orbit + 1}/{S.orbits} · Board {st.hand + 1}/{S.seats}</span><span>Table {k + 1}</span>
      <span>This orbit <b className={tone(net)}>{signed(net)}</b></span>{prev && <Rank res={res} g={g} stage={orb.stage} F={F} me={me} mine={prev} reveal={reveal} turn={mineNow} left={left} />}
      <PastHands orbits={() => [...res.orbits.slice(0, g).map((o) => scoredOrbit(o, me)), myOrbit(st, g, k, me)]} any={g > 0 || st.results.length > 0} reveal={reveal} turn={mineNow} left={left} /></div></div>
    {lostBar}{awayBar}{news.length > 0 && <div className="banner" role="status"><b>{news.join(" and ")}</b> ran out of time twice. A bot is playing {news.length > 1 ? "their seats" : "their seat"} now.</div>}{err && <div className="banner bad" role="alert">{err}</div>}
    <Table st={st} me={mySeat} auto={R.auto} reveal={reveal} />
    <div className={"dock" + (clocked ? " timed" : "")}>
      {over ? <div className="result"><div><b>{h.winners.map((w) => (w === mySeat ? "You" : st.spec.seats[w].name)).join(" and ") || "Nobody"}</b> {h.winners.length > 1 ? "split" : h.winners[0] === mySeat ? "win" : "wins"} {h.pot}{h.showdown ? ` with ${article(h.names[h.winners[0]])}` : ""}</div>
        <div className={"net " + tone(h.net[mySeat])}>{signed(h.net[mySeat])} this board</div>
        {h.start[mySeat] > 0 && <NextUp key={st.hand} last={st.hand + 1 >= S.seats} />}</div>
        : mineNow ? <BetControls st={st} onAct={move} left={left} />
          : st.start[mySeat] <= 0 ? <p className="sub">You're out of chips for this orbit. Everyone starts again with {st.spec.stack} next orbit.</p>
            : st.folded[mySeat] && !fast ? <button className="b slate" onClick={() => setFast(true)}>Skip to the result</button>
              : <p className="sub">{turn?.human && !R.auto[turn.id] ? `Waiting for ${turn.name}` : " "}</p>}
    </div>
  </div>
}
const article = (n) => (["Pair", "Straight", "Flush", "Full House", "Straight Flush"].includes(n) ? "a " + n.toLowerCase() : (n || "").toLowerCase())

function Waiting({ res, me, live }) {
  if (!res.current) return null
  return <ul className="same">{res.current.tables.map((x, i) => <li key={x.key}><span>Table {i + 1}<small>{x.spec.seats.filter((s) => s.human).map((s) => (s.id === me ? "You" : s.name) + (x.run.auto[s.id] ? " (bot playing)" : "")).join(", ") || "all bots"}</small></span>
    <span>{x.run.done ? "finished" : live && !live.includes(x.key) ? "still playing" : `board ${x.run.st.hand + 1} of ${x.spec.hands}`}</span><span>{x.run.done ? "✓" : live && !live.includes(x.key) ? "" : `${x.run.waiting.id === me ? "your" : x.run.waiting.name + "'s"} turn`}</span></li>)}</ul>
}

function Final({ res, slots, me, t, F, onExit }) {
  const my = res.standings.find((r) => r.id === me), coach = useMemo(() => playerCoach(res, me), [res, me]), awards = useMemo(() => eventAwards(t, slots, res).rows, [t, slots, res]), won = awards.find((a) => a.id === me), most = maxMps(F)
  const parOf = (i) => (res.players[me].ptOrbits ? res.orbits[i].score[me].par : 0)
  const stats = useMemo(() => eventStats(res), [res])
  return <Page wide onBack={onExit} back="Back to the lobby">
    <div className="over">{t.name || F.name} · Final result</div>
    <h2>{my ? (my.place === 1 ? "You won the tournament" : `You finished ${ord(my.place)} of ${F.size}`) : `${res.standings[0].name} won`}</h2>
    {my && (onImps(my) ? <><div className="big"><b className={leadTone(my)}>{leadText(my)}</b><span>in total over {my.n} orbits{my.pts != null && `, ${impText(my.imps)} and ${+(my.pts - my.imps).toFixed(1)} for matchpoints`}. {my.par ? signed(my.par, 1).replace(".0", "") : 0} is an average score.</span><p className="imp-line">{pct(my.pct)} of the possible matchpoints, {ord(my.pctPlace)} by matchpoints</p></div>
      <h3>Your {my.pts != null ? "points" : "IMPs"} in each orbit</h3>
      <div className="strip">{(res.players[me].ptOrbits || res.players[me].impOrbits).map((x, i) => <span key={i}><i style={{ height: 28 + Math.max(-22, Math.min(22, (x - parOf(i)) * 2)) }} className={tone(Math.round((x - parOf(i)) * 1e9))} /><small>{signed(x, res.players[me].impOrbits.length > 8 ? 0 : 1)}</small></span>)}</div></>
      : <>
      <div className="big"><b>{pct(my.pct)}</b><span>overall score: your share of the possible matchpoints (MP), averaged over {my.n} orbits. 50% is an average score.</span><p className={"imp-line " + tone(my.imps)}>{impText(my.imps)}, {ord(my.impPlace)} by IMPs</p></div>
      <h3>Your MP in each orbit</h3>
      <div className="strip">{res.players[me].pct.map((p, i) => <span key={i} title={`Orbit ${i + 1}: ${mpNum({ pct: p, of: most[i] })} of ${most[i]} MP`}><i style={{ height: 6 + p * 44 }} className={p > .5 ? "up" : p < .5 ? "dn" : ""} /><small>{mpNum({ pct: p, of: most[i] })}</small></span>)}</div>
      <p className="note">The most possible is {F.stages.length > 1 ? F.stages.slice(0, res.orbits[my.n - 1].stage + 1).map((s, i) => `${s.tables - 1} in each orbit of stage ${i + 1}`).join(" and ") : `${F.stages[0].tables - 1} in each orbit`}.</p>
      </>)}
    {won && <div className="where in">You earned <b>{won.mp.toFixed(2)} masterpoints</b>.{AWARDS.some((e) => e.id === t.id) ? "" : " They join your total once the result has been checked."}</div>}
    <LookBack orbits={res.orbits} me={me} reveal />
    {t.official && my && !slots[me]?.uid && <p className="note">Masterpoints go to players with an account. Sign in before you take a seat next time to earn them.</p>}
    <Standings rows={res.standings} me={me} awards={awards} stats={stats} reveal cuts={cutLines(F, 0, true)} caption={F.stages.length > 1 ? "Players below a cut line keep the place they had when they missed it." : undefined} />
    <StyleNote />
    <Swings list={coach.worst} title="Boards worth another look" /><Swings list={coach.best} title="Your best boards" />
    {coach.all[0] > 0 && <p className="note">For advice from all your games, open “Your coach” in the lobby.</p>}
  </Page>
}
