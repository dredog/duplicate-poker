import { useEffect, useRef, useState } from "react"
import { streetsOf, seatAt, actText, lineOf } from "../engine/hands.js"
import { typeName } from "../engine/profiles.js"
import { MiniCards, signed, tone } from "./bits.jsx"

// Hands to look back on, one entry per orbit: { n, tables, first, seat, hide }. `first` is the table to list first and
// `seat` the one I held, or -1. In a scored orbit every table has played the cards, so showing all of them can't help
// anyone who still has to play them. My orbit in progress has `hide`: my own table only, and only the cards I saw there.

const namesAt = (spec, me) => spec.seats.map((s) => (s.id === me && s.human ? "You" : s.name))
export function scoredOrbit(orb, me) {
  const seat = orb.plan.findIndex((row) => row.includes(me))
  return { n: orb.g + 1, seat, first: seat < 0 ? 0 : orb.plan[seat].indexOf(me), tables: orb.tables.map((x, k) => ({ key: x.key, label: `Table ${k + 1}`, spec: x.spec, results: x.run.st.results, names: namesAt(x.spec, me) })) }
}
// st: the table as my page shows it, which can be behind the saved actions.
export const myOrbit = (st, g, k, me) => ({ n: g + 1, hide: true, first: 0, seat: st.spec.seats.findIndex((s) => s.id === me), tables: [{ key: "mine", label: `Table ${k + 1}`, spec: st.spec, results: st.results, names: namesAt(st.spec, me) }] })

// Every board of an orbit, with what my seat won at each table. Someone who wasn't in the orbit sees the boards only.
function Boards({ orbit, ...rest }) {
  const { n, tables, first, seat, hide } = orbit, [open, setOpen] = useState(null), playing = seat >= 0
  const end = (x) => { const h = x.results[x.results.length - 1]; return h ? h.start[seat] + h.net[seat] : 0 }
  const cols = playing ? tables.map((x, k) => ({ ...x, k })).sort((a, b) => (b.k === first) - (a.k === first) || end(b) - end(a)) : []
  if (!tables[0].results.length) return <p className="note">No board of this orbit is finished yet.</p>
  return <>
    <p className="note">{hide ? "Tap a board to see how it was played. The other tables and everyone's cards are added when the orbit is scored." : "Tap a board to see how every table played it."}</p>
    <div className="scroll"><table className="boards"><thead><tr><th>{playing ? "Your cards" : "Board"}</th><th>{playing ? "Seat" : "Cards on the table"}</th>{cols.map((c) => <th key={c.key}>{c.names[seat]}</th>)}</tr></thead>
      <tbody>{tables[0].results.map((h, i) => <BoardRow key={i} i={i} onOpen={setOpen} cards={playing ? h.hole[seat] : null}>
        <td>{playing ? seatAt(h, seat) : <MiniCards cs={h.board} />}</td>
        {cols.map((c) => <Net key={c.key} h={c.results[i]} seat={seat} />)}</BoardRow>)}</tbody></table></div>
    {open != null && <HandSheet {...rest} tables={tables} first={first} hide={hide} board={open} setBoard={setOpen} seat={playing ? seat : 0} title={`Orbit ${n}`} />}
  </>
}
export const OrbitBoards = ({ orb, me, ...rest }) => <Boards orbit={scoredOrbit(orb, me)} {...rest} />
// A click anywhere on the row counts; the button is there for the keyboard and for screen readers.
export const BoardRow = ({ i, cards, onOpen, children }) => <tr className="tap" onClick={() => onOpen(i)}><td><button className="open" aria-haspopup="dialog" aria-label={`Board ${i + 1}: see how it was played`}>{cards ? <MiniCards cs={cards} /> : i + 1}</button></td>{children}</tr>
export const Net = ({ h, seat }) => <td className={tone(h.net[seat])}>{h.start[seat] <= 0 ? "out" : signed(h.net[seat])}</td>

// Pick an orbit, then a board. Starts on the newest orbit that has a finished board.
function Orbits({ orbits, ...rest }) {
  const [at, setAt] = useState(null), last = orbits.length - 1, i = at ?? (orbits[last].tables[0].results.length || !last ? last : last - 1)
  return <>
    {last > 0 && <div className="pick" role="group" aria-label="Orbit"><span>Orbit</span>{orbits.map((o, j) => <button key={o.n} className={"chip " + (i === j ? "on" : "")} aria-pressed={i === j} onClick={() => setAt(j)}>{o.n}</button>)}</div>}
    <Boards key={i} orbit={orbits[i]} {...rest} />
  </>
}

// Look back at any finished orbit of a tournament, and at `now`, my orbit that isn't scored yet.
export function LookBack({ orbits, now, me, reveal, open }) {
  if (!orbits.length && !now) return null
  return <details open={open}><summary>Look back at every hand</summary><Orbits orbits={[...orbits.map((o) => scoredOrbit(o, me)), ...(now ? [now] : [])]} reveal={reveal} /></details>
}

// The button above the table for the hands played so far. Play goes on behind it, and the way back shows my clock.
// orbits: a function that returns them, so that nothing is worked out while this is closed. any: whether there are any yet.
export function PastHands({ any, ...rest }) {
  const [open, setOpen] = useState(false)
  if (!any) return null
  return <><button className="rank" aria-haspopup="dialog" onClick={() => setOpen(true)}>Hands<span aria-hidden="true"> ▾</span></button>{open && <PastSheet {...rest} onClose={() => setOpen(false)} />}</>
}
export const CloseButton = ({ turn, left, onClick }) => <button className={"b " + (turn ? "green" : "slate")} onClick={onClick}>{turn ? "Your turn" : "Close"}{left != null ? ` (${left})` : ""}</button>
function PastSheet({ orbits, reveal, turn, left, onClose }) {
  const box = useRef(null)
  useEffect(() => { box.current.showModal() }, [])
  // React also passes on the closing of a board's own sheet inside this one, which must leave this one open.
  return <dialog className="sheet" ref={box} aria-label="Previous hands" onClose={(e) => { if (e.target === box.current) onClose() }} onClick={(e) => { if (e.target === box.current) box.current.close() }}>
    <div className="sheet-in">
      <header><h2>Previous hands</h2><CloseButton turn={turn} left={left} onClick={() => box.current.close()} /></header>
      <Orbits orbits={orbits()} reveal={reveal} turn={turn} left={left} onTurn={onClose} />
    </div></dialog>
}

// One board at every table. tables: [{ key, label, spec, results, names }], and `first` is the one to list on top.
// hide: show only the cards that were seen at the table. onTurn: what the button does when it is my turn to act.
export function HandSheet({ tables, first = 0, board, setBoard, seat: start, title, reveal, left, hide, turn, onTurn }) {
  const box = useRef(null), [seat, setSeat] = useState(start)
  useEffect(() => { box.current.showModal() }, [])
  const total = tables[0].results.length, h0 = tables[0].results[board], n = h0.start.length
  const rows = tables.map((x, k) => ({ ...x, k, h: x.results[board] })).sort((a, b) => (b.k === first) - (a.k === first) || b.h.net[seat] - a.h.net[seat])
  const order = Array.from({ length: n }, (_, i) => (h0.btn + 1 + i) % n)
  return <dialog className="sheet" ref={box} aria-label={`${title}, board ${board + 1}`} onClose={() => setBoard(null)} onClick={(e) => { if (e.target === box.current) box.current.close() }}>
    <div className="sheet-in">
      <header><h2>{title}, board {board + 1}</h2><CloseButton turn={turn} left={left} onClick={() => (turn ? onTurn() : box.current.close())} /></header>
      <div className="runout"><button className="chip" disabled={!board} onClick={() => setBoard(board - 1)} aria-label="Previous board">←</button><MiniCards cs={h0.board} /><button className="chip" disabled={board + 1 >= total} onClick={() => setBoard(board + 1)} aria-label="Next board">→</button></div>
      <p className="note">{hide ? "The cards you saw. Tap a seat to follow that player. Everyone's cards show once the orbit is scored." : "Everyone's cards, the same at every table. Tap a seat to compare the players who held them."}</p>
      <div className="holes" role="group" aria-label="Seat">{order.map((s) => <button key={s} className={"chip " + (s === seat ? "on" : "")} aria-pressed={s === seat} onClick={() => setSeat(s)}>{seatAt(h0, s)}{s === start && tables[first].names[s] === "You" ? " (you)" : ""}{!hide || s === start || (h0.showdown && !h0.folded[s]) ? <MiniCards cs={h0.hole[s]} /> : <span>not shown</span>}</button>)}</div>
      {rows.map((x) => <TableHand key={x.key} x={x} seat={seat} reveal={reveal} />)}
    </div></dialog>
}

function TableHand({ x, seat, reveal }) {
  const { h, spec, names } = x, p = spec.seats[seat], out = h.start[seat] <= 0, mine = names[seat] === "You"
  const streets = streetsOf(h, spec), back = h.skipped ? 0 : streets[streets.length - 1].end - h.pot
  const by = h.hist.some((a) => a.s === seat && a.auto) && p.human
  return <section className={"at-table" + (mine ? " me" : "")}>
    <div className="top"><span><b>{names[seat]}</b><small>{x.label}{reveal && !p.human ? ` · ${typeName(p.type)}` : ""}{out ? "" : ` · started with ${h.start[seat]}`}</small></span><b className={"net " + tone(h.net[seat])}>{out ? "out" : signed(h.net[seat])}</b></div>
    <p>{lineOf(h, seat)}{by && <small> The clock or a bot acted for this player.</small>}</p>
    {!h.skipped && <details><summary>All the action</summary>
      {streets.map((st) => <div key={st.name} className="street-log"><div><b>{st.name}</b> {st.cards.length > 0 && <MiniCards cs={st.cards} />}<small>pot {st.pot}</small></div>
        {st.acts.length > 0 ? <ul>{st.acts.map((a, i) => <li key={i} className={a.s === seat ? "on" : a.a === "f" ? "off" : ""}>{seatAt(h, a.s)} {names[a.s]}: {actText(a)}</li>)}</ul> : <p>No more betting.</p>}</div>)}
      <p>{h.winners.map((w) => names[w]).join(" and ")} won {h.pot}{h.showdown ? `. Best hand: ${h.names[h.winners[0]].toLowerCase()}` : " without a showdown"}.{back > 0 && ` The last ${back} of the final bet went back, because nobody matched it.`}</p>
    </details>}
  </section>
}
