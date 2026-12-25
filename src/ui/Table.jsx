import { useEffect, useState } from "react"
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

export function BetControls({ st, onAct, left }) {
  const L = legal(st), pot = potOf(st), bb = st.spec.bb, [to, setTo] = useState(0)
  const id = st.hand + "_" + st.k
  const fit = (v) => Math.max(L.min, Math.min(L.max, Math.round(v)))
  const presets = st.street === 0 && st.cur <= bb ? [["2.2x", 2.2 * bb], ["3x", 3 * bb], ["4x", 4 * bb]] : st.street === 0 ? [["2.5x", st.cur * 2.5], ["3x", st.cur * 3], ["4x", st.cur * 4]]
    : [["33%", .33], ["50%", .5], ["75%", .75], ["Pot", 1]].map(([l, f]) => [l, st.cur + (pot + L.toCall) * f])
  useEffect(() => setTo(fit(presets[st.street ? 1 : 0][1])), [id]) // eslint-disable-line
  const word = st.cur === 0 ? "Bet" : "Raise to"
  return <div className="controls">
    {left != null && <div className={"shot " + (left <= 10 ? "hurry" : "")}>{left}s to act</div>}
    <div className="row">
      {L.toCall > 0 && <button className="b red" onClick={() => onAct("f")}>Fold</button>}
      {L.toCall > 0 ? <button className="b green" onClick={() => onAct("c")}>Call {L.toCall}</button> : <button className="b slate" onClick={() => onAct("c")}>Check</button>}
      {L.canRaise && L.min < L.max && <button className="b orange" onClick={() => onAct("r" + fit(to))}>{word} {fit(to)}</button>}
      {L.canRaise && <button className="b purple" onClick={() => onAct("r" + L.max)}>All in {st.chips[L.seat]}</button>}
    </div>
    {L.canRaise && L.min < L.max && <>
      <div className="row small">{presets.map(([l, v]) => <button key={l} className={"chip " + (fit(v) === fit(to) ? "on" : "")} onClick={() => setTo(fit(v))}>{l} <span>{fit(v)}</span></button>)}</div>
      <div className="row slide"><input aria-label="Bet size" type="range" min={L.min} max={L.max} step="5" value={to} onChange={(e) => setTo(+e.target.value)} /><input aria-label="Type a bet size" type="number" inputMode="numeric" value={to} onChange={(e) => setTo(+e.target.value)} onKeyDown={(e) => e.key === "Enter" && onAct("r" + fit(to))} /></div>
    </>}
  </div>
}
