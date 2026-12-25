// Shared storage on Firebase Firestore, used by the Vercel site.
import { initializeApp } from "firebase/app"
import { getAuth } from "firebase/auth"
import { mergeLog } from "../engine/games.js"
import { initializeFirestore, persistentLocalCache, persistentMultipleTabManager, getDocFromServer, getDocsFromServer, doc, collection, getDoc, getCountFromServer, setDoc, deleteDoc, onSnapshot, updateDoc, runTransaction, query, orderBy, limit, where, getDocs, disableNetwork, enableNetwork } from "firebase/firestore"
import { amend } from "../schedule.js"
import { END } from "../engine/tournament.js"
import { accounts } from "./account.js"
import { keepAwake } from "./wake.js"
const REST = "https://firestore.googleapis.com"
export function firebaseStore(env) {
  const app = initializeApp({
    apiKey: env.VITE_FIREBASE_API_KEY, authDomain: env.VITE_FIREBASE_AUTH_DOMAIN, projectId: env.VITE_FIREBASE_PROJECT_ID,
    storageBucket: env.VITE_FIREBASE_STORAGE_BUCKET, messagingSenderId: env.VITE_FIREBASE_MESSAGING_SENDER_ID, appId: env.VITE_FIREBASE_APP_ID,
  })
  // A copy kept in the browser makes reconnecting cheap: only what changed is read again. This has to come before accounts().
  const db = initializeFirestore(app, { localCache: persistentLocalCache({ tabManager: persistentMultipleTabManager() }) }), auth = accounts(app)
  const change = (ref, f) => runTransaction(db, async (tx) => { const s = await tx.get(ref), next = f(s.exists() ? s.data() : {}); if (next) tx.set(ref, next); return !!next })
  const sending = new Map() // for each table, the action being saved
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
    // Every open page pays one database read for each change it follows. With `want`, a page follows only what
    // want({ slots, logs }) says (see tablesToFollow), and `live` lists the tables it has up to date. Without it, all logs.
    watch(id, cb, err, want) {
      const d = { slots: {}, logs: {}, live: null, stale: true, syncs: 0 }, open = new Map(), me = {}, col = (k) => collection(db, "tourneys", id, k)
      let over = false, loaded = !want, again = null, ask = null
      const settle = () => {
        if (over || !loaded || !open.get("slots").known) return
        if (want) {
          clearTimeout(ask); const w = want(d), keys = w.tables, need = ["slots", ...keys, ...(w.ended ? ["ended " + w.ended] : [])]
          if (w.again) ask = setTimeout(settle, w.again)
          // A table is dropped once it isn't needed, but not while a move of ours there could still be refused.
          for (const [k, x] of open) if (!need.includes(k) && !x.saving) { stop(x); open.delete(k) }
          for (const k of keys) if (!open.has(k)) follow(k, at(id, "logs", k), (s) => { d.logs = { ...d.logs, [k]: s.data()?.acts || {} } })
          if (w.ended && !open.has("ended " + w.ended)) follow("ended " + w.ended, query(col("logs"), where("acts." + END, "==", w.ended)), (s) => { d.logs = { ...d.logs, ...Object.fromEntries(s.docs.map((x) => [x.id, x.data().acts])) } })
          d.live = keys.filter((k) => open.get(k).known && !open.get(k).old && !open.get(k).saving)
        } else if (!open.get("logs").known) return
        const all = [...open.values()], old = all.some((x) => x.known && x.old), waiting = all.some((x) => !x.known)
        // Catching up can take several steps: my table ended, so the others are needed, and then the next orbit. Show it all at once.
        if (waiting && !old && d.stale) return
        if (d.stale && !old) d.syncs++
        d.stale = old; behind.set(me, old); cb({ ...d })
      }
      const stop = (x) => { clearTimeout(x.retry); x.off?.() }
      const follow = (k, ref, take) => {
        const x = { known: false, old: true, saving: false }; open.set(k, x)
        // An error ends a listener for good, so start another.
        const listen = (wait) => {
          x.off = onSnapshot(ref, { includeMetadataChanges: true }, (s) => {
            wait = 2000
            // Before the first answer there is nothing to show, not an empty table.
            if (!x.known && s.metadata.fromCache) return
            take(s); x.known = true; x.old = s.metadata.fromCache; x.saving = s.metadata.hasPendingWrites; settle()
          }, (e) => { x.old = true; if (x.known) settle(); err?.(e); x.retry = setTimeout(() => listen(Math.min(wait * 2, 30000)), wait) })
        }
        listen(2000)
      }
      // Everything played so far, read once.
      const load = async (wait = 2000) => {
        try { const s = await getDocsFromServer(col("logs")); s.docs.forEach((x) => { d.logs[x.id] = x.data().acts || {} }); loaded = true; settle() } catch (e) { if (over) return; err?.(e); again = setTimeout(() => load(Math.min(wait * 2, 30000)), wait) }
      }
      behind.set(me, true)
      follow("slots", col("slots"), (s) => { d.slots = Object.fromEntries(s.docs.map((x) => [x.id, x.data()])) })
      if (want) load(); else follow("logs", col("logs"), (s) => { d.logs = Object.fromEntries(s.docs.map((x) => [x.id, x.data().acts || {}])) })
      return () => { over = true; behind.delete(me); clearTimeout(again); clearTimeout(ask); open.forEach(stop) }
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
    // Add an action without reading the table first. The rules refuse to change one that is already saved: false means someone
    // else's came first. With no connection it waits, and is sent once there is one. The next action waits for it, and is
    // dropped if it was refused, because it was chosen at a table that had gone another way.
    act(id, table, key, v) {
      const ref = at(id, "logs", table), before = sending.get(ref.path)
      const mine = (async () => {
        if (before && (await before.catch(() => false)) !== true) return false
        try { await setDoc(ref, { acts: { [key]: v } }, { merge: true }); return true } catch (e) {
          if (e.code !== "permission-denied") throw e
          await getDocFromServer(ref).catch(() => {}) // by now the page shows what was saved instead
          return false
        }
      })()
      const end = () => { if (sending.get(ref.path) === mine) sending.delete(ref.path) }
      sending.set(ref.path, mine); mine.then(end, end)
      return mine
    },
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
