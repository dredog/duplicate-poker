// Saves in this browser only. Used for games against bots, and as a stand-in when no server is set up.
const mem = {}
export const box = {
  get(k, d = null) { try { const v = localStorage.getItem(k); return v ? JSON.parse(v) : k in mem ? mem[k] : d } catch { return k in mem ? mem[k] : d } },
  set(k, v) { mem[k] = v; try { localStorage.setItem(k, JSON.stringify(v)) } catch { /* private mode: kept until the page closes */ } },
  del(k) { delete mem[k]; try { localStorage.removeItem(k) } catch { /* same */ } },
}
const K = (id) => "dp.t." + id
const subs = new Map()
const add = (id, f) => { subs.set(id, [...(subs.get(id) || []), f]); f(); return () => subs.set(id, (subs.get(id) || []).filter((x) => x !== f)) }
const ping = (id) => (subs.get(id) || []).forEach((f) => f())
// Other tabs of the same browser see changes too.
try { addEventListener("storage", (e) => { if (e.key && e.key.startsWith("dp.t.")) ping(e.key.slice(5)) }) } catch { /* no window */ }
const read = (id) => box.get(K(id)) || { slots: {}, logs: {} }
const change = (id, f) => { const d = read(id); if (f(d) === false) return false; box.set(K(id), d); ping(id); return true }

export const localStore = {
  kind: "local", live: false, uid: null,
  async create(t) { change(t.id, (d) => { d.t = t }); change("index", (d) => { d.list = [t, ...(d.list || [])].slice(0, 20) }); return t },
  save(t) { change(t.id, (d) => { d.t = t }) },
  read,
  list: (cb) => add("index", () => cb(read("index").list || [])),
  watch: (id, cb) => add(id, () => cb(read(id))),
  async claim(id, i, data) { return change(id, (d) => { if (d.slots[i] && d.slots[i].pid !== data.pid) return false; d.slots[i] = data }) },
  async leave(id, i) { change(id, (d) => { delete d.slots[i] }) },
  async act(id, table, key, v) { return change(id, (d) => { const l = (d.logs[table] = d.logs[table] || {}); if (key in l) return false; l[key] = v }) },
  drop(id) { box.del(K(id)) },
}
