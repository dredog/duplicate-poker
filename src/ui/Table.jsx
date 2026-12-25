import { useEffect, useRef, useState } from "react"
import { legal, potOf, seatName, posOf, STREETS } from "../engine/orbit.js"
import { standinFor } from "../engine/tournament.js"
import { typeName } from "../engine/profiles.js"
import { useTypeName } from "./PlayerTag.jsx"
import { Card } from "./bits.jsx"

function Seat({ st, s, me, spot, auto, reveal }) {
  const p = st.spec.seats[s], live = st.phase === "play", active = live && st.toAct === s, over = st.phase === "handOver"
  const human = useTypeName(p.human && s !== me ? p.name : ""), bot = p.human && !!auto[p.id]
  const type = bot ? `${typeName(standinFor(st.spec))} bot` : p.human ? human : reveal ? typeName(p.type) : ""
  const out = st.out[s], folded = st.folded[s] && !out
  const last = [...st.hist].reverse().find((h) => h.s === s && h.st === st.street)
  const show = s === me || (over && st.last.showdown && !st.last.folded[s])
  const did = last && ({ f: "", x: "check", c: "call", b: "bet", r: "raise" }[last.a] + (last.allin ? " all in" : ""))
  return <div className={`seat ${active ? "active" : ""} ${folded || out ? "folded" : ""} ${s === me ? "mine" : ""}`} style={spot}>
    <div className="plate">
      <div className="who"><span className={p.human && !bot ? "hum" : ""}>{s === me ? "You" : p.name}</span></div>
      <div className={"pos" + (folded ? " fold" : "")}>{folded ? "Folded" : seatName(posOf(st, s), st.n)}{st.btn === s && <span className="btnchip">D</span>}{type ? <small className={"type" + (bot ? " standin" : "")}>{type}</small> : null}</div>
      <div className={"stack " + (st.chips[s] > st.spec.stack ? "up" : st.chips[s] < st.spec.stack ? "low" : "")}>{out ? "Out" : st.chips[s].toLocaleString("en-US")}</div>
      {live && st.bet[s] > 0 && <div className="bet">{st.bet[s]}</div>}
      {live && !folded && did && !active && <div className="did">{did}</div>}
      {over && st.last.wins[s] > 0 && <div className="bet won">+{st.last.wins[s]}</div>}
    </div>
    {!out && !(folded && s !== me) && <div className="hole">{st.hole[s].map((c, i) => <Card key={i} c={c} down={!show} size={s === me ? "m" : "s"} gold={s === me} />)}</div>}
  </div>
}

export default function Table({ st, me, auto, reveal }) {
  const spots = Array.from({ length: st.n }, (_, i) => { const a = Math.PI / 2 + (Math.PI * 2 * i) / st.n; return { left: 50 + 41 * Math.cos(a) + "%", top: 49 + (i ? 39 : 37) * Math.sin(a) + "%" } })
  const from = me >= 0 ? me : 0, over = st.phase === "handOver", board = over ? st.runout : st.board
  return <div className="felt-wrap">
    <div className="felt" />
    <div className="mid">
      <div className="street">{over ? "result" : STREETS[st.street]}</div>
      <div className="pot">POT {over ? st.last.pot : potOf(st)}</div>
      <div className="board">{board.map((c) => <Card key={c} c={c} size="s" />)}</div>
    </div>
    {spots.map((p, i) => { const s = (from + i) % st.n; return <Seat key={s} st={st} s={s} me={me} spot={p} auto={auto} reveal={reveal} /> })}
  </div>
}

// How far one tap moves the bet: a round number, roughly 4 to 10% of the pot and never under half a big blind.
// A pot of 300 gives 25, a pot of 60 gives 5.
const stepFor = (pot, bb) => Math.max([100, 50, 25, 10, 5, 2].find((n) => n <= pot / 10) || 1, Math.ceil(bb / 2))

// Holding repeats, and after a second or so moves five steps at a time.
function Step({ label, sign, id, off, onStep }) {
  const timer = useRef(0), step = useRef(onStep)
  step.current = onStep
  const stop = () => clearTimeout(timer.current)
  const start = (e) => {
    if (e.button) return
    stop()
    let k = 0
    const go = () => { step.current(k > 12 ? 5 : 1); timer.current = setTimeout(go, k++ ? 90 : 400) }
    go()
  }
  useEffect(() => stop, [id, off])
  return <button className="step" aria-label={label} disabled={off} onPointerDown={start} onPointerUp={stop} onPointerCancel={stop} onPointerLeave={stop}
    onContextMenu={(e) => e.preventDefault()} onClick={(e) => e.detail === 0 && onStep(1)}>{sign}</button>
}

export function BetControls({ st, onAct, left }) {
  const L = legal(st), pot = potOf(st), bb = st.spec.bb, [to, setTo] = useState(0)
  const id = st.hand + "_" + st.k
  const fit = (v) => Math.max(L.min, Math.min(L.max, Math.round(v)))
  const presets = st.street === 0 && st.cur <= bb ? [bb < 5 ? ["2x", 2 * bb] : ["2.2x", 2.2 * bb], ["3x", 3 * bb], ["4x", 4 * bb]] : st.street === 0 ? [["2.5x", st.cur * 2.5], ["3x", st.cur * 3], ["4x", st.cur * 4]]
    : [["33%", .33], ["50%", .5], ["75%", .75], ["Pot", 1]].map(([l, f]) => [l, st.cur + (pot + L.toCall) * f])
  useEffect(() => setTo(fit(presets[st.street ? 1 : 0][1])), [id]) // eslint-disable-line
  // Land on whole steps: with a step of 25, + goes from 99 to 100 and − from 99 to 75.
  const step = stepFor(pot + L.toCall, bb)
  const nudge = (n) => setTo((v) => fit(((n > 0 ? Math.floor : Math.ceil)(fit(v) / step) + n) * step))
  const word = st.cur === 0 ? "Bet" : "Raise to"
  // Every action keeps its place: one that isn't allowed right now is dimmed, never removed.
  const sized = L.canRaise && L.min < L.max
  return <div className="controls">
    {left != null && <div className={"shot " + (left <= 10 ? "hurry" : "")}>{left}s to act</div>}
    <div className="acts">
      <button className="b red" disabled={!L.toCall} onClick={() => onAct("f")}>Fold</button>
      {L.toCall > 0 ? <button className="b green" onClick={() => onAct("c")}>Call {L.toCall}</button> : <button className="b slate" onClick={() => onAct("c")}>Check</button>}
      <button className="b orange" disabled={!sized} onClick={() => onAct("r" + fit(to))}>{sized ? `${word} ${fit(to)}` : st.cur === 0 ? "Bet" : "Raise"}</button>
      <button className="b purple" disabled={!L.canRaise} onClick={() => onAct("r" + L.max)}>All in {st.chips[L.seat]}</button>
    </div>
    {sized && <>
      <div className="row small">{presets.map(([l, v]) => <button key={l} className={"chip " + (fit(v) === fit(to) ? "on" : "")} onClick={() => setTo(fit(v))}>{l} <span>{fit(v)}</span></button>)}</div>
      <div className="row size">
        <Step label="Bet less" sign="−" id={id} off={fit(to) <= L.min} onStep={(n) => nudge(-n)} />
        <input aria-label="Type a bet size" type="number" inputMode="numeric" value={to} onChange={(e) => setTo(+e.target.value)} onKeyDown={(e) => e.key === "Enter" && onAct("r" + fit(to))} />
        <Step label="Bet more" sign="+" id={id} off={fit(to) >= L.max} onStep={nudge} />
      </div>
    </>}
  </div>
}
