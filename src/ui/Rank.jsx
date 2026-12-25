import { useEffect, useMemo, useRef, useState } from "react"
import { fieldAfter, orbitsIn } from "../engine/tournament.js"
import { eventStats } from "../engine/stats.js"
import Standings, { cutLines } from "./Standings.jsx"
import { ord, mainText } from "./bits.jsx"

export const StyleNote = () => <p className="note">VPIP is the share of hands a player chose to put chips in before the flop. PFR is the share they raised before the flop. Both cover this event only, and can swing a lot over so few hands.</p>

// My place in the bar above the table. Tapping it opens the overall standings over the table, while play goes on behind.
export default function Rank({ mine, ...rest }) {
  const [open, setOpen] = useState(false)
  return <><button className="rank" aria-haspopup="dialog" onClick={() => setOpen(true)}>{ord(mine.place)} · {mainText(mine)}<span aria-hidden="true"> ▾</span></button>
    {open && <Sheet {...rest} onClose={() => setOpen(false)} />}</>
}
// Everything here is as of the last scored orbit, like the place that was tapped.
function Sheet({ res, g, stage, F, me, reveal, turn, left, onClose }) {
  const box = useRef(null), rows = useMemo(() => fieldAfter(res, g), [res, g]), stats = useMemo(() => eventStats(res, g), [res, g])
  useEffect(() => { box.current.showModal() }, [])
  return <dialog className="sheet" ref={box} aria-label="Overall standings" onClose={onClose} onClick={(e) => { if (e.target === box.current) box.current.close() }}>
    <div className="sheet-in">
      <header><h2>Overall standings</h2><button className={"b " + (turn ? "green" : "slate")} onClick={() => box.current.close()}>{turn ? `Your turn${left != null ? ` (${left})` : ""}` : "Close"}</button></header>
      <Standings rows={rows} me={me} cuts={cutLines(F, stage)} reveal={reveal} stats={stats} caption={`After ${g} of ${orbitsIn(F)} orbits. Updates when an orbit is scored.`} />
      <StyleNote />
    </div></dialog>
}
