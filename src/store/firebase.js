// Shared storage on Firebase Firestore, used by the Vercel site.
import { initializeApp } from "firebase/app"
import { getAuth } from "firebase/auth"
import { mergeLog } from "../engine/games.js"
import { getFirestore, doc, collection, getDoc, getCountFromServer, setDoc, deleteDoc, onSnapshot, updateDoc, runTransaction, query, orderBy, limit, where, getDocs, disableNetwork, enableNetwork } from "firebase/firestore"
import { amend } from "../schedule.js"
import { accounts } from "./account.js"
import { keepAwake } from "./wake.js"
const REST = "https://firestore.googleapis.com"
export function firebaseStore(env) {
  const app = initializeApp({
    apiKey: env.VITE_FIREBASE_API_KEY, authDomain: env.VITE_FIREBASE_AUTH_DOMAIN, projectId: env.VITE_FIREBASE_PROJECT_ID,
    storageBucket: env.VITE_FIREBASE_STORAGE_BUCKET, messagingSenderId: env.VITE_FIREBASE_MESSAGING_SENDER_ID, appId: env.VITE_FIREBASE_APP_ID,
  })
  const auth = accounts(app), db = getFirestore(app)
  const change = (ref, f) => runTransaction(db, async (tx) => { const s = await tx.get(ref), next = f(s.exists() ? s.data() : {}); if (next) tx.set(ref, next); return !!next })
  const behind = new Map() // for each open watch, whether it is behind the server
  keepAwake({ restart: async () => { await disableNetwork(db); await enableNetwork(db) }, stale: () => [...behind.values()].some(Boolean) })
  const at = (id, k, i) => doc(db, "tourneys", id, k, String(i))
  return {
    kind: "firebase", live: true, uid: null, auth,
    async create(t) { await setDoc(doc(db, "tourneys", t.id), t); return t },
    list: (cb, err, max = 80) => onSnapshot(query(collection(db, "tourneys"), orderBy("startAt", "desc"), limit(max)), (s) => cb(s.docs.map((d) => amend(d.data()))), err),
    get: async (id) => { const s = await getDoc(doc(db, "tourneys", id)); return s.exists() ? amend(s.data()) : null },
    count: async (id) => (await getCountFromServer(collection(db, "tourneys", id, "slots"))).data().count,
    // Along with the slots and logs, cb gets `stale` (what it shows may be behind the server) and `syncs`, which goes up
    // each time the page has caught up after being behind.
    watch(id, cb, err) {
      const d = { slots: {}, logs: {}, stale: true, syncs: 0 }, got = {}, offs = {}, retry = {}, me = {}
      const emit = () => {
        if (!got.slots || !got.logs) return
        const stale = got.slots.old || got.logs.old
        if (d.stale && !stale) d.syncs++
        d.stale = stale; behind.set(me, stale); cb({ ...d })
      }
      // An error ends a listener for good, so start another.
      const listen = (k, read, wait = 2000) => {
        offs[k] = onSnapshot(collection(db, "tourneys", id, k), { includeMetadataChanges: true }, (s) => {
          wait = 2000
          // Before the first answer there is nothing to show, not an empty table.
          if (!got[k] && s.metadata.fromCache) return
          d[k] = {}; s.docs.forEach((x) => { d[k][x.id] = read(x.data()) }); got[k] = { old: s.metadata.fromCache }; emit()
        }, (e) => {
          if (got[k]) { got[k].old = true; emit() }
          err?.(e); retry[k] = setTimeout(() => listen(k, read, Math.min(wait * 2, 30000)), wait)
        })
      }
      behind.set(me, true)
      listen("slots", (x) => x); listen("logs", (x) => x.acts || {})
      return () => { behind.delete(me); for (const k in offs) { clearTimeout(retry[k]); offs[k]() } }
    },
    claim: (id, i, data) => change(at(id, "slots", i), (o) => (o.pid && o.pid !== data.pid ? null : data)),
    touch: (id, i, fields) => updateDoc(at(id, "slots", i), fields),
    // Note when a player put the game in the background. A phone may freeze the page at any moment after that, and the
    // library's own connection with it, so this is one plain request that the browser finishes by itself.
    async hide(id, i, when) {
      const token = await getAuth(app).currentUser?.getIdToken()
      const r = await fetch(`${REST}/v1/projects/${env.VITE_FIREBASE_PROJECT_ID}/databases/(default)/documents/tourneys/${id}/slots/${i}?updateMask.fieldPaths=hid&currentDocument.exists=true&key=${env.VITE_FIREBASE_API_KEY}`, {
        method: "PATCH", keepalive: true, headers: { "content-type": "application/json", ...(token && { authorization: "Bearer " + token }) }, body: JSON.stringify({ fields: { hid: { integerValue: String(when) } } }),
      })
      if (!r.ok) throw new Error("database " + r.status)
    },
    leave: (id, i) => deleteDoc(at(id, "slots", i)),
    act: (id, table, key, v) => change(at(id, "logs", table), (o) => (o.acts && key in o.acts ? null : { acts: { ...o.acts, [key]: v } })),
    // Lengthen a saved log. False means another page has already played on differently.
    async extend(id, who, key, log) {
      let how; await change(at(id, "logs", who), (o) => { how = mergeLog(o.acts?.[key], log); return how === "write" ? { acts: { ...o.acts, [key]: log } } : null })
      return how !== "clash"
    },
    stats: {
      put: (rec, newer, merge) => change(doc(db, "stats", rec.id), (o) => { const old = o.id ? o : null; return newer(rec, old) ? merge(rec, old) : null }),
      of: async (user) => (await getDocs(query(collection(db, "stats"), where("user", "==", user)))).docs.map((d) => d.data()),
      recent: async () => (await getDocs(query(collection(db, "stats"), orderBy("at", "desc"), limit(40)))).docs.map((d) => d.data()),
    },
  }
}
