// Shared storage on Firebase Firestore, used by the Vercel site.
import { initializeApp } from "firebase/app"
import { getAuth } from "firebase/auth"
import { mergeLog } from "../engine/games.js"
import { getFirestore, doc, collection, getDoc, getCountFromServer, setDoc, deleteDoc, onSnapshot, updateDoc, runTransaction, query, orderBy, limit, where, getDocs } from "firebase/firestore"
import { accounts } from "./account.js"
const REST = "https://firestore.googleapis.com"
export function firebaseStore(env) {
  const app = initializeApp({
    apiKey: env.VITE_FIREBASE_API_KEY, authDomain: env.VITE_FIREBASE_AUTH_DOMAIN, projectId: env.VITE_FIREBASE_PROJECT_ID,
    storageBucket: env.VITE_FIREBASE_STORAGE_BUCKET, messagingSenderId: env.VITE_FIREBASE_MESSAGING_SENDER_ID, appId: env.VITE_FIREBASE_APP_ID,
  })
  const auth = accounts(app), db = getFirestore(app)
  const change = (ref, f) => runTransaction(db, async (tx) => { const s = await tx.get(ref), next = f(s.exists() ? s.data() : {}); if (next) tx.set(ref, next); return !!next })
  const at = (id, k, i) => doc(db, "tourneys", id, k, String(i))
  return {
    kind: "firebase", live: true, uid: null, auth,
    async create(t) { await setDoc(doc(db, "tourneys", t.id), t); return t },
    list: (cb, err, max = 80) => onSnapshot(query(collection(db, "tourneys"), orderBy("startAt", "desc"), limit(max)), (s) => cb(s.docs.map((d) => d.data())), err),
    get: async (id) => { const s = await getDoc(doc(db, "tourneys", id)); return s.exists() ? s.data() : null },
    count: async (id) => (await getCountFromServer(collection(db, "tourneys", id, "slots"))).data().count,
    watch(id, cb, err) {
      const d = { slots: {}, logs: {} }, got = {}, emit = () => { if (got.s && got.l) cb({ ...d }) }
      const a = onSnapshot(collection(db, "tourneys", id, "slots"), (s) => { d.slots = {}; s.docs.forEach((x) => { d.slots[x.id] = x.data() }); got.s = 1; emit() }, err)
      const b = onSnapshot(collection(db, "tourneys", id, "logs"), (s) => { d.logs = {}; s.docs.forEach((x) => { d.logs[x.id] = x.data().acts || {} }); got.l = 1; emit() }, err)
      return () => { a(); b() }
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
      put: (rec, newer) => change(doc(db, "stats", rec.id), (o) => (newer(rec, o.id ? o : null) ? rec : null)),
      of: async (user) => (await getDocs(query(collection(db, "stats"), where("user", "==", user)))).docs.map((d) => d.data()),
      recent: async () => (await getDocs(query(collection(db, "stats"), orderBy("at", "desc"), limit(40)))).docs.map((d) => d.data()),
    },
  }
}
