import { useEffect, useRef, useState } from "react"
import { streetsOf, seatAt, actText, lineOf } from "../engine/hands.js"
import { typeName } from "../engine/profiles.js"
import { MiniCards, signed, tone } from "./bits.jsx"

// Hands to look back on. Only give these finished orbits: every table has then played the cards, so showing all of
// them can't help anyone who still has to play them.

// The tables of one finished tournament orbit, in the form HandSheet reads.
const orbitTables = (orb, me) => orb.tables.map((x, k) => ({
  key: x.key, label: `Table ${k + 1}`, spec: x.spec, results: x.run.st.results,
  names: x.spec.seats.map((s) => (s.id === me && s.human ? "You" : s.name)),
}))

// Every board of an orbit, with what my seat won at each table. Someone who wasn't in the orbit sees the boards only.
export function OrbitBoards({ orb, me, reveal, left }) {
  const [open, setOpen] = useState(null), tables = orbitTables(orb, me), seat = orb.plan.findIndex((row) => row.includes(me)), playing = seat >= 0
  const mineAt = playing ? orb.plan[seat].indexOf(me) : 0
  const cols = playing ? tables.map((x, k) => ({ ...x, k, chips: orb.tables[k].run.st.chips[seat] })).sort((a, b) => (b.k === mineAt) - (a.k === mineAt) || b.chips - a.chips) : []
  return <>
    <p className="note">Tap a board to see how every table played it.</p>
    <div className="scroll"><table className="boards"><thead><tr><th>{playing ? "Your cards" : "Board"}</th><th>{playing ? "Seat" : "Cards on the table"}</th>{cols.map((c) => <th key={c.key}>{c.names[seat]}</th>)}</tr></thead>
      <tbody>{tables[0].results.map((h, i) => <BoardRow key={i} i={i} onOpen={setOpen} cards={playing ? h.hole[seat] : null}>
        <td>{playing ? seatAt(h, seat) : <MiniCards cs={h.board} />}</td>
        {cols.map((c) => <Net key={c.key} h={c.results[i]} seat={seat} />)}</BoardRow>)}</tbody></table></div>
    {open != null && <HandSheet tables={tables} first={mineAt} board={open} setBoard={setOpen} seat={playing ? seat : 0} title={`Orbit ${orb.g + 1}`} reveal={reveal} left={left} />}
  </>
}
// A click anywhere on the row counts; the button is there for the keyboard and for screen readers.
export const BoardRow = ({ i, cards, onOpen, children }) => <tr className="tap" onClick={() => onOpen(i)}><td><button className="open" aria-haspopup="dialog" aria-label={`Board ${i + 1}: see how every table played it`}>{cards ? <MiniCards cs={cards} /> : i + 1}</button></td>{children}</tr>
export const Net = ({ h, seat }) => <td className={tone(h.net[seat])}>{h.start[seat] <= 0 ? "out" : signed(h.net[seat])}</td>

// Look back at any finished orbit of a tournament.
export function LookBack({ orbits, me, reveal, open }) {
  const [at, setAt] = useState(null)
  if (!orbits.length) return null
  const i = Math.min(at ?? orbits.length - 1, orbits.length - 1)
  return <details open={open}><summary>Look back at every hand</summary>
    <div className="pick" role="group" aria-label="Orbit"><span>Orbit</span>{orbits.map((o, j) => <button key={j} className={"chip " + (i === j ? "on" : "")} aria-pressed={i === j} onClick={() => setAt(j)}>{j + 1}</button>)}</div>
    <OrbitBoards key={i} orb={orbits[i]} me={me} reveal={reveal} />
  </details>
}

// One board at every table. tables: [{ key, label, spec, results, names }], and `first` is the one to list on top.
export function HandSheet({ tables, first = 0, board, setBoard, seat: start, title, reveal, left }) {
  const box = useRef(null), [seat, setSeat] = useState(start)
  useEffect(() => { box.current.showModal() }, [])
  const total = tables[0].results.length, h0 = tables[0].results[board], n = h0.start.length
  const rows = tables.map((x, k) => ({ ...x, k, h: x.results[board] })).sort((a, b) => (b.k === first) - (a.k === first) || b.h.net[seat] - a.h.net[seat])
  const order = Array.from({ length: n }, (_, i) => (h0.btn + 1 + i) % n)
  return <dialog className="sheet" ref={box} aria-label={`${title}, board ${board + 1}`} onClose={() => setBoard(null)} onClick={(e) => { if (e.target === box.current) box.current.close() }}>
    <div className="sheet-in">
      <header><h2>{title}, board {board + 1}</h2><button className="b slate" onClick={() => box.current.close()}>Close{left != null ? ` (${left})` : ""}</button></header>
      <div className="runout"><button className="chip" disabled={!board} onClick={() => setBoard(board - 1)} aria-label="Previous board">←</button><MiniCards cs={h0.board} /><button className="chip" disabled={board + 1 >= total} onClick={() => setBoard(board + 1)} aria-label="Next board">→</button></div>
      <p className="note">Everyone's cards, the same at every table. Tap a seat to compare the players who held them.</p>
      <div className="holes" role="group" aria-label="Seat">{order.map((s) => <button key={s} className={"chip " + (s === seat ? "on" : "")} aria-pressed={s === seat} onClick={() => setSeat(s)}>{seatAt(h0, s)}{s === start && tables[first].names[s] === "You" ? " (you)" : ""}<MiniCards cs={h0.hole[s]} /></button>)}</div>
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
