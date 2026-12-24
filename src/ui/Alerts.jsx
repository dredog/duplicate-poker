import { useEffect, useRef, useState } from "react"
import { alertState, turnOn, turnOff, attach, askAlert, clearAlerts, carryMe } from "../store/alerts.js"

const away = (s) => !!(s && s.push && s.hid)

// Runs in every player's page during a live tournament. It keeps this player's `hid` up to date, and asks for an
// alert when the game is waiting for someone who has it in the background.
export function useTurnAlerts({ t, store, data, res, mine }) {
  const now = useRef({}); now.current = { data, res }
  const seat = mine == null ? null : +mine, slot = data?.slots[mine], wants = !!slot?.push, over = !!res?.done
  const waiting = (id) => { for (const x of now.current.res?.current?.tables || []) if (x.run.waiting?.id === id) return { table: x.key, key: x.run.waiting.key } }

  useEffect(() => {
    if (seat == null || !wants || over || !store.touch) return
    const mark = () => {
      const hid = document.hidden
      if (!hid) { if (now.current.data.slots[seat]?.hid) store.touch(t.id, seat, { hid: 0 }).catch(() => {}); return clearAlerts() }
      const at = Date.now(); store.hide(t.id, seat, at).catch(() => document.hidden && store.touch(t.id, seat, { hid: at })).catch(() => {})
      const w = waiting(seat); if (w) askAlert(t, seat, w, true)
    }
    if (!document.hidden) mark()
    document.addEventListener("visibilitychange", mark)
    return () => document.removeEventListener("visibilitychange", mark)
  }, [t, store, seat, wants, over]) // eslint-disable-line

  // One page asks at once; the others hold back a little longer each, in case that one has gone.
  const timers = useRef({})
  useEffect(() => {
    if (seat == null || !res?.current) return
    const here = Object.keys(data.slots).map(Number).filter((i) => !away(data.slots[i])).sort((a, b) => a - b)
    const rank = document.hidden ? 0 : Math.max(0, here.indexOf(seat))
    for (const x of res.current.tables) {
      const w = x.run.waiting; if (!w || !away(data.slots[w.id])) continue
      const id = x.key + w.key; if (timers.current[id]) continue
      timers.current[id] = setTimeout(() => {
        const still = waiting(w.id)
        if (still?.key === w.key && still.table === x.key && away(now.current.data.slots[w.id])) askAlert(t, w.id, still)
        else delete timers.current[id]
      }, 300 + Math.min(rank, 4) * 2000)
    }
  }, [data, res]) // eslint-disable-line
  useEffect(() => () => Object.values(timers.current).forEach(clearTimeout), [])
}

export function AlertSwitch({ t, store, seat, slot, small }) {
  const [state, setState] = useState("none"), [busy, setBusy] = useState(false), [err, setErr] = useState(""), [help, setHelp] = useState(false)
  useEffect(() => { let on = true; alertState(store).then((s) => on && setState(s)); return () => { on = false } }, [store])
  // On for this phone: every seat it takes gets alerts.
  useEffect(() => { if (state === "on") attach(store, t, seat, slot).catch(() => setErr("Alerts couldn't be set up for this tournament. Turn them off and on again.")) }, [state, seat]) // eslint-disable-line
  const showing = help && state === "install"
  useEffect(() => (showing ? carryMe(store) : undefined), [showing, store])
  if (state === "none") return null
  const press = async () => {
    setErr("")
    if (state === "install" || state === "blocked") return setHelp((h) => !h)
    setBusy(true)
    try {
      if (state === "on") { setState("off"); await turnOff(store, t, seat) }
      else setState((await turnOn()) ? "on" : await alertState(store))
    } catch { setErr("Alerts couldn't be changed. Check your connection and try again.") }
    setBusy(false)
  }
  return <div className={"alerts" + (small ? " small" : "")}>
    <button className={"chip" + (state === "on" ? " on" : "")} aria-pressed={state === "on"} disabled={busy} onClick={press}>{state === "on" ? "Turn alerts are on" : "Alert me when it's my turn"}</button>
    {!small && state !== "on" && <p className="note">Get a notification when it's your turn and you have another app open.</p>}
    {showing && <div className="banner"><b>On an iPhone or iPad, alerts need the game on your Home Screen.</b>
      <ol><li>Tap Share, then Add to Home Screen.</li><li>Open Duplicate Poker from your Home Screen. If you have an account, sign in there.</li><li>Open this tournament there and tap "Alert me when it's my turn".</li></ol></div>}
    {help && state === "blocked" && <div className="banner">Notifications are blocked for this site. Allow them in your browser or phone settings, then reload this page.</div>}
    {err && <p className="bad" role="alert">{err}</p>}
  </div>
}
