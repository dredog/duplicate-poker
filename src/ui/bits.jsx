import { useEffect, useRef, useState } from "react"
import { RANK_CH, SUIT_CH } from "../engine/cards.js"

// ─── Sounds ───
let ctxA = null
const audio = () => (ctxA = ctxA || new (window.AudioContext || window.webkitAudioContext)())
export function playDing() { try { const c = audio(), o = c.createOscillator(), g = c.createGain(), t = c.currentTime; o.connect(g); g.connect(c.destination); o.frequency.setValueAtTime(880, t); o.frequency.setValueAtTime(1174, t + .08); g.gain.setValueAtTime(.15, t); g.gain.exponentialRampToValueAtTime(.001, t + .3); o.start(t); o.stop(t + .3) } catch { /* no sound */ } }
export function playChips() { try { const c = audio(); for (let i = 0; i < 5; i++) { const t = c.currentTime + i * .04 + Math.random() * .02, b = c.createBuffer(1, c.sampleRate * .03, c.sampleRate), d = b.getChannelData(0); for (let j = 0; j < d.length; j++) d[j] = (Math.random() * 2 - 1) * .15; const s = c.createBufferSource(), g = c.createGain(), f = c.createBiquadFilter(); f.type = "bandpass"; f.frequency.value = 3000 + Math.random() * 3000; f.Q.value = 2; s.buffer = b; s.connect(f); f.connect(g); g.connect(c.destination); g.gain.setValueAtTime(.12, t); g.gain.exponentialRampToValueAtTime(.001, t + .06); s.start(t) } } catch { /* no sound */ } }

const face = (c) => { const r = RANK_CH[c >> 2]; return r === "T" ? "10" : r }
const red = (c) => (c & 3) === 1 || (c & 3) === 2
export function Card({ c, down, size = "m", gold }) {
  if (down) return <span className={`card back ${size}`} aria-hidden="true" />
  return <span className={`card ${size} ${red(c) ? "red" : ""} ${gold ? "gold" : ""}`} aria-label={face(c) + SUIT_CH[c & 3]}><b>{face(c)}</b><i>{SUIT_CH[c & 3]}</i></span>
}
export const MiniCards = ({ cs }) => <span className="mini">{cs.map((c) => <span key={c} className={red(c) ? "r" : ""}>{face(c)}{SUIT_CH[c & 3]}</span>)}</span>

export const signed = (n, d = 0) => { const v = +n.toFixed(d), z = v === 0 ? 0 : v; return (z > 0 ? "+" : z < 0 ? "−" : "") + Math.abs(z).toLocaleString("en-US", { minimumFractionDigits: d, maximumFractionDigits: d }) }
export const pct = (x, d = 1) => (x * 100).toFixed(d).replace(/\.0$/, "") + "%"
export const impText = (n, d = 1) => `${signed(n, d)} ${Math.abs(n) === 1 ? "IMP" : "IMPs"}`
// Matchpoints (MP) are for one orbit. An overall score is a percentage of the most possible. s: a score with pct and of.
export const mpNum = (s) => String(+(s.pct * s.of).toFixed(1))
export const mpText = (s) => `${mpNum(s)} MP`
// Whether IMPs, alone or as part of the points, decide places in the event that this row or player belongs to.
export const onImps = (r) => r?.main === "imps" || r?.main === "pts"
// Points or IMPs, whichever the event uses. r: a row, a player or one orbit's score. Only points have an average that isn't 0.
export const lead = (r) => r.pts ?? r.imps
export const leadText = (r) => (r.pts != null ? `${signed(r.pts, 1)} points` : impText(r.imps))
export const leadTone = (r) => tone(Math.round((lead(r) - (r.par || 0)) * 1e9))
// The score that decides places, in short.
export const mainText = (r) => (onImps(r) ? leadText(r) : pct(r.pct))
export const tone = (n) => (n > 0 ? "up" : n < 0 ? "dn" : "")
export const ord = (n) => { const t = n % 100; return n + (t > 10 && t < 14 ? "th" : ["th", "st", "nd", "rd"][n % 10] || "th") }
export const clockTime = (ms) => new Date(ms).toLocaleString([], { weekday: "short", month: "short", day: "numeric", hour: "numeric", minute: "2-digit" })

export function useNow(every = 1000) { const [n, set] = useState(Date.now()); useEffect(() => { const i = setInterval(() => set(Date.now()), every); return () => clearInterval(i) }, [every]); return n }
// How long a finished board stays up before the next one is dealt.
export const PAUSE = 4000
// True once `key` has been the same for `ms`. Drawing the page again meanwhile doesn't start the wait over.
export function useHeld(key, ms) {
  const [held, setHeld] = useState("")
  useEffect(() => { if (!key) return; const i = setTimeout(() => setHeld(key), ms); return () => clearTimeout(i) }, [key, ms])
  return !!key && held === key
}
export const NextUp = ({ last }) => <p className="next-up">{last ? "The orbit's score is next" : "Next board coming up"}<i aria-hidden="true" style={{ animationDuration: PAUSE + "ms" }} /></p>
export function Countdown({ to }) {
  const s = Math.max(0, Math.ceil((to - useNow()) / 1000)), h = Math.floor(s / 3600), m = Math.floor(s / 60) % 60, z = (n) => String(n).padStart(2, "0")
  return <span className="count">{h > 0 ? h + ":" : ""}{z(m)}:{z(s % 60)}</span>
}
// A question over the page. Escape, a tap outside it and "no" all leave things as they are.
export function Ask({ title, children, yes, no, onYes, onClose }) {
  const box = useRef(null)
  useEffect(() => { box.current.showModal() }, [])
  return <dialog className="ask" ref={box} aria-label={title} onClose={onClose} onClick={(e) => { if (e.target === box.current) box.current.close() }}>
    <div><h2>{title}</h2><p>{children}</p><button className="b green full" autoFocus onClick={() => box.current.close()}>{no}</button><button className="b slate full" onClick={() => { box.current.close(); onYes() }}>{yes}</button></div></dialog>
}
// The small button at the top left of every page. label: where it goes, for screen readers. ask: what to confirm first, if anything.
export function Back({ onBack, label = "Back", ask }) {
  const [asking, setAsking] = useState(false)
  return <><button className="back" aria-label={label} onClick={() => (ask ? setAsking(true) : onBack())}><span aria-hidden="true">←</span> Back</button>
    {asking && <Ask {...ask} onYes={onBack} onClose={() => setAsking(false)} />}</>
}
export const Page = ({ children, wide, onBack, back, ask }) => <main className="page"><div className={"panel" + (wide ? " wide" : "")}>{onBack && <Back onBack={onBack} label={back} ask={ask} />}{children}</div></main>
