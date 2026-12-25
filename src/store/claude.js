// Shared storage when the game runs as a page on claude.ai.
import { mergeLog } from "../engine/games.js"
const wait = (ms) => new Promise((r) => setTimeout(r, ms))
export async function claudeStore() {
  if (!globalThis.claude?.use) return null
  const within = (p) => Promise.race([p, wait(15000).then(() => null)])
  const db = await within(globalThis.claude.use("db"))
  if (!db) return null
  const user = await within(globalThis.claude.use("user"))
  const uid = user ? await user.id().catch(() => null) : null
  const canWrite = user ? await user.can("data.write").catch(() => null) : null
  const me = Math.random().toString(36).slice(2)
  // Change one document while nobody else is changing it. `f` returns the new body, or null to leave it.
  async function locked(path, f) {
    const ref = db.doc(path)
    for (let i = 0; i < 14; i++) {
      const l = await ref.acquire({ holder: me, ttlMs: 2000 })
      if (l.acquired) {
        const s = await ref.get(), next = f(s.exists ? s.data() || {} : {})
        if (next) await ref.set(next)
        return !!next
      }
      await wait(150 + Math.random() * 350)
    }
    throw new Error("The table is busy. Try again.")
  }
  // One change at a time from this page.
  let chain = Promise.resolve()
  const queue = (f) => { const p = chain.then(f, f); chain = p.catch(() => {}); return p }
  const T = (id) => "tourneys/" + id
  const allStats = () => new Promise((ok, no) => { const off = db.collection("stats").onSnapshot((s) => { ok(s.docs.map((d) => d.data()).filter((r) => r && r.user)); setTimeout(() => off()) }, no) })
  return {
    kind: "claude", live: true, uid, readOnly: canWrite === false,
    create: (t) => queue(async () => { await db.doc(T(t.id)).set(t); return t }),
    list: (cb, err) => db.collection("tourneys").onSnapshot((s) => cb(s.docs.map((d) => d.data()).filter((d) => d && d.startAt)), err),
    get: async (id) => { const s = await db.doc(T(id)).get(); return s.exists ? s.data() : null },
    count: (id) => new Promise((done, fail) => { let off = null, n = null; off = db.collection(T(id) + "/slots").onSnapshot((s) => { n = s.docs.length; done(n); off?.() }, fail); if (n != null) off() }),
    watch(id, cb, err) {
      const d = { slots: {}, logs: {} }, got = {}, emit = () => { if (got.s && got.l) cb({ ...d }) }
      const a = db.collection(T(id) + "/slots").onSnapshot((s) => { d.slots = {}; s.docs.forEach((x) => { const v = x.data(); if (v && v.pid) d.slots[x.id] = v }); got.s = 1; emit() }, err)
      const b = db.collection(T(id) + "/logs").onSnapshot((s) => { d.logs = {}; s.docs.forEach((x) => { d.logs[x.id] = x.data()?.acts || {} }); got.l = 1; emit() }, err)
      return () => { a(); b() }
    },
    claim: (id, i, data) => queue(() => locked(`${T(id)}/slots/${i}`, (o) => (o.pid && o.pid !== data.pid ? null : data))),
    leave: (id, i) => queue(() => db.doc(`${T(id)}/slots/${i}`).delete()),
    act: (id, table, key, v) => queue(() => locked(`${T(id)}/logs/${table}`, (o) => (o.acts && key in o.acts ? null : { acts: { ...o.acts, [key]: v } }))),
    // Lengthen a saved log. False means another page has already played on differently.
    async extend(id, who, key, log) {
      let how; await queue(() => locked(`${T(id)}/logs/${who}`, (o) => { how = mergeLog(o.acts?.[key], log); return how === "write" ? { acts: { ...o.acts, [key]: log } } : null }))
      return how !== "clash"
    },
    stats: {
      put: (rec, newer, merge) => queue(() => locked("stats/" + rec.id, (o) => { const old = o.id ? o : null; return newer(rec, old) ? merge(rec, old) : null })),
      of: async (user) => (await allStats()).filter((r) => r.user === user),
      finished: async (user) => (await allStats()).filter((r) => r.user === user && r.place > 0).length,
      recent: async () => (await allStats()).sort((a, b) => b.at - a.at).slice(0, 40),
    },
  }
}
