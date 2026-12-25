// "Your turn" alerts for a phone that has another app open. api/alerts.js sends them and public/sw.js shows them.
// A seat that wants alerts carries two extra fields: `push`, the phone's locked push address, and `hid`, when its
// player last put the game in the background (0 while it is on screen).
import { box, myId } from "./index.js"

const API = "/api/alerts", ON = "dp.alerts"
const nav = globalThis.navigator || {}
const iPhone = /iP(hone|ad|od)/.test(nav.userAgent) || (/Mac/.test(nav.userAgent) && nav.maxTouchPoints > 1)
const installed = () => nav.standalone === true || !!globalThis.matchMedia?.("(display-mode: standalone)").matches
const can = () => "serviceWorker" in nav && "PushManager" in globalThis && "Notification" in globalThis
const post = (body, more) => fetch(API, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body), ...more })

// Ask once per visit whether the site can send alerts, and get everything ready: iPhones only allow the permission
// question straight after a tap, so nothing slow may come between the two.
let ready = null
const setUp = () => (ready = ready || (async () => {
  if (__CLAUDE_PAGE__) return null
  const key = await fetch(API).then((r) => (r.ok ? r.json() : null)).then((d) => d?.key || null).catch(() => null)
  if (key && can()) await nav.serviceWorker.register("/sw.js")
  return key
})().catch(() => null))

// none: this site or browser can't. install: an iPhone that needs the game on its Home Screen first.
export async function alertState(store) {
  if (store?.kind !== "firebase" || !(await setUp())) return "none"
  if (iPhone && !installed()) return "install"
  if (!can()) return "none"
  if (Notification.permission === "denied") return "blocked"
  return Notification.permission === "granted" && box.get(ON) ? "on" : "off"
}
async function subscribe() {
  const key = await setUp(), reg = await nav.serviceWorker.ready, bytes = Uint8Array.from(atob(key.replace(/-/g, "+").replace(/_/g, "/")), (c) => c.charCodeAt(0))
  let sub = await reg.pushManager.getSubscription()
  const k = sub?.options?.applicationServerKey, same = k && String(new Uint8Array(k)) === String(bytes)
  if (sub && !same) { await sub.unsubscribe(); sub = null } // the site's key has changed
  return sub || reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: bytes })
}
export async function turnOn() {
  if (await Notification.requestPermission() !== "granted") return false
  await subscribe(); box.set(ON, true); return true
}
// Give a seat this phone's address. Skipped when the seat already has it.
export async function attach(store, t, seat, slot) {
  const sub = (await subscribe()).toJSON(), mark = [t.id, seat, await setUp(), sub.endpoint].join("|")
  if (slot.push && box.get("dp.sealed") === mark) return
  const r = await post({ op: "seal", sub, t: t.id, seat }); if (!r.ok) throw new Error("alerts " + r.status)
  await store.touch(t.id, seat, { push: (await r.json()).push, hid: document.hidden ? Date.now() : 0 }); box.set("dp.sealed", mark)
}
export async function turnOff(store, t, seat) { box.del(ON); box.del("dp.sealed"); await store.touch(t.id, seat, { push: "", hid: 0 }) }

// `left`: the player is leaving the page now, so the request must outlive it, and the alert waits a few seconds.
export const askAlert = (t, seat, turn, left) => post({ op: "turn", t: t.id, seat, ...turn, left }, { keepalive: !!left }).catch(() => {})
export const clearAlerts = () => { if (can()) nav.serviceWorker.getRegistration().then((r) => r?.getNotifications()).then((l) => l?.forEach((n) => n.close())).catch(() => {}) }

// The Home Screen app on an iPhone starts with empty storage, so without this it would not know a guest's seat.
// While the instructions are showing, the address carries who they are; the manifest has no start_url, so the
// Home Screen icon keeps that address. Only the installed app reads it.
export function carryMe(store) {
  const was = location.href, u = new URL(was)
  u.searchParams.set("me", myId(store)); u.searchParams.set("name", box.get("dp.name", ""))
  try { history.replaceState(null, "", u) } catch { return () => {} }
  return () => { try { history.replaceState(null, "", was) } catch { /* framed */ } }
}
export function arrive() {
  if (__CLAUDE_PAGE__) return
  try {
    const u = new URL(location.href), me = u.searchParams.get("me")
    if (me) {
      if (installed() && !box.get("dp.pid") && /^p[a-z0-9]{8,40}$/.test(me)) { box.set("dp.pid", me); if (!box.get("dp.name")) box.set("dp.name", (u.searchParams.get("name") || "").slice(0, 18)) }
      u.searchParams.delete("me"); u.searchParams.delete("name"); history.replaceState(null, "", u)
    }
    // A tapped alert opens its tournament, whatever this page was showing.
    nav.serviceWorker?.addEventListener("message", (e) => { if (e.data?.open) { location.hash = e.data.open; location.reload() } })
  } catch { /* framed */ }
}
