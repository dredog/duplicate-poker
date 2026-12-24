import { localStore, box } from "./local.js"
import { claudeStore } from "./claude.js"
export { localStore, box }
let opened
export const sharedStore = () => (opened = opened || open())
async function open() {
  const c = await claudeStore().catch(() => null)
  if (c) return c
  if (!__CLAUDE_PAGE__ && import.meta.env.VITE_FIREBASE_PROJECT_ID) return (await import("./firebase.js")).firebaseStore(import.meta.env)
  return localStore
}
// Who this browser is without an account: a random id, or the claude.ai viewer id when there is one.
export function myId(store) {
  let tab = null; try { tab = sessionStorage.getItem("dp.pid") } catch { /* blocked */ }
  if (tab) return tab
  if (store?.uid) return store.uid
  let p = box.get("dp.pid"); if (!p) { p = "p" + Math.random().toString(36).slice(2, 10) + Date.now().toString(36); box.set("dp.pid", p) } return p
}
// Who is playing. `pids` are all the ids whose seats are this person's: a seat taken before signing in is still theirs.
export function whoAmI(store, acct, name) {
  const guest = myId(store), uid = acct?.name ? acct.uid : null
  return { pid: uid || guest, pids: uid ? [uid, guest] : [guest], uid, name: name.trim().slice(0, 18) }
}
// What a seat says about its player. A seat with a uid can only be changed by that account (see firestore.rules).
export const seatOf = (who) => ({ name: who.name, pid: who.pid, ...(who.uid ? { uid: who.uid } : {}) })
// Read one tournament once, using the same subscription the game uses.
export const once = (store, id) => new Promise((ok, no) => {
  let off = null, over = false
  const end = (f) => (x) => { if (over) return; over = true; clearTimeout(i); setTimeout(() => off?.()); f(x) }
  const i = setTimeout(end(no), 15000)
  off = store.watch(id, end(ok), end(no))
})
