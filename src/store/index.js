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
// Who this browser is. No login: a random id, or the claude.ai viewer id when there is one.
export function myId(store) {
  let tab = null; try { tab = sessionStorage.getItem("dp.pid") } catch { /* blocked */ }
  if (tab) return tab
  if (store?.uid) return store.uid
  let p = box.get("dp.pid"); if (!p) { p = "p" + Math.random().toString(36).slice(2, 10) + Date.now().toString(36); box.set("dp.pid", p) } return p
}
