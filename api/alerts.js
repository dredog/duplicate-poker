// Sends "your turn" alerts to phones. The site has no other server code: players' pages notice that someone who has
// the game in the background is due to act, and ask this function to alert them.
//   GET                                       the public key a browser needs to subscribe (null until ALERT_SECRET is set)
//   POST { op: "seal", sub, t, seat }         locks a browser's push address so that it can sit in the public database
//   POST { op: "turn", t, seat, table, key }  checks the saved game, then alerts that seat
import { createCipheriv, createDecipheriv, createECDH, createHash, hkdfSync, randomBytes } from "node:crypto"
import { generateRequestDetails } from "web-push"
import { official, amend } from "../src/schedule.js"

const SITE = "https://duplicate-poker.vercel.app"
const LASTS = 8 * 3600e3        // no alerts later than this after a tournament's start
const LEFT_WAIT = 5000          // someone who has just left the page may be coming straight back

// Everything secret comes from one variable, so there is one thing to set and nothing to generate.
const N = BigInt("0xffffffff00000000ffffffffffffffffbce6faada7179e84f3b9cac2fc632551") // order of P-256
let made = null
export function keys(secret = process.env.ALERT_SECRET) {
  if (!secret || secret.length < 32) return null
  if (made?.secret === secret) return made
  const part = (name, size) => Buffer.from(hkdfSync("sha256", secret, "duplicate-poker", name, size))
  const priv = Buffer.from(((BigInt("0x" + part("vapid", 48).toString("hex")) % (N - 1n)) + 1n).toString(16).padStart(64, "0"), "hex")
  const ec = createECDH("prime256v1"); ec.setPrivateKey(priv)
  return (made = { secret, privateKey: priv.toString("base64url"), publicKey: ec.getPublicKey().toString("base64url"), box: part("seal", 32) })
}

export function seal(k, data) {
  const iv = randomBytes(12), c = createCipheriv("aes-256-gcm", k.box, iv)
  const body = Buffer.concat([c.update(JSON.stringify(data)), c.final()])
  return Buffer.concat([iv, c.getAuthTag(), body]).toString("base64url")
}
export function unseal(k, text) {
  try {
    const b = Buffer.from(text, "base64url"), d = createDecipheriv("aes-256-gcm", k.box, b.subarray(0, 12), { authTagLength: 16 })
    d.setAuthTag(b.subarray(12, 28))
    return JSON.parse(Buffer.concat([d.update(b.subarray(28)), d.final()]).toString())
  } catch { return null }
}

// Only the browsers' own push services, so this can't be used to send requests anywhere else.
const PUSH_HOSTS = [/^fcm\.googleapis\.com$/, /^([\w-]+\.)*push\.apple\.com$/, /^([\w-]+\.)*push\.services\.mozilla\.com$/, /^([\w-]+\.)*notify\.windows\.com$/]
export function goodSub(s) {
  try {
    const u = new URL(s.endpoint)
    return u.protocol === "https:" && !u.port && s.endpoint.length < 1000 && PUSH_HOSTS.some((h) => h.test(u.hostname))
      && /^[\w-]{80,100}$/.test(s.keys.p256dh) && /^[\w-]{20,30}$/.test(s.keys.auth)
  } catch { return false }
}

// The database is readable by anyone, so reading needs no credentials.
async function read(path) {
  const { VITE_FIREBASE_PROJECT_ID: p, VITE_FIREBASE_API_KEY: key, FIRESTORE_EMULATOR_HOST: emu } = process.env
  const r = await fetch(`${emu ? "http://" + emu : "https://firestore.googleapis.com"}/v1/projects/${p}/databases/(default)/documents/${path}?key=${key}`)
  if (r.status === 404) return null
  if (!r.ok) throw new Error("database " + r.status)
  return (await r.json()).fields || {}
}
const num = (f) => Number(f?.integerValue ?? f?.doubleValue ?? 0)

// Several pages can ask about the same turn. This memory lasts as long as the function stays warm; when it doesn't,
// the phone recognises a repeat by its `turn` and stays quiet.
const sent = new Map()
const once = (id) => { const now = Date.now(); for (const [k, at] of sent) if (now - at > 10 * 60e3) sent.delete(k); if (sent.has(id)) return false; sent.set(id, now); return true }

const ID = /^[\w-]{1,60}$/, TABLE = /^\w{0,10}o\d{1,2}t\d$/, TURN = /^h\d{1,2}_\d{1,3}$/
const seatOk = (s) => Number.isInteger(s) && s >= 0 && s < 100

async function turn(k, { t, seat, table, key, left }) {
  const id = [t, seat, table, key].join("|")
  if (sent.has(id)) return "already sent"
  if (left) await new Promise((r) => setTimeout(r, LEFT_WAIT))
  const [slot, log, event] = await Promise.all([read(`tourneys/${t}/slots/${seat}`), read(`tourneys/${t}/logs/${table}`),
    official(Date.now(), 2).find((x) => x.id === t) || read(`tourneys/${t}`).then((d) => d && amend({ id: t, name: d.name?.stringValue, startAt: num(d.startAt) }))])
  const since = event ? Date.now() - event.startAt : -1
  if (since < 0 || since > LASTS) return "not running"
  if (!slot?.push?.stringValue || !num(slot.hid)) return "not away"
  if (log?.acts?.mapValue?.fields?.[key]) return "already played"
  const to = unseal(k, slot.push.stringValue)
  if (!to || to.t !== t || to.seat !== seat || !goodSub(to.sub)) return "no address"
  if (!once(id)) return "already sent"
  const first = /o0t\d$/.test(table) && /^h0_[0-4]$/.test(key) // nobody acts twice in the first five actions
  const req = generateRequestDetails(to.sub, JSON.stringify({
    title: first ? "The tournament has started. It's your turn." : "It's your turn", body: `${event.name || "Duplicate Poker"}. Tap to play before your time runs out.`, turn: id, t,
  }), {
    vapidDetails: { subject: SITE, publicKey: k.publicKey, privateKey: k.privateKey }, contentEncoding: "aes128gcm",
    // Late alerts are useless, and only the newest one matters.
    TTL: 60, urgency: "high", topic: createHash("sha256").update(t + "|" + seat).digest("base64url").slice(0, 32),
  })
  const r = await fetch(req.endpoint, { method: "POST", headers: req.headers, body: req.body })
  if (!r.ok) { sent.delete(id); console.error("push refused", new URL(req.endpoint).hostname, r.status, (await r.text()).slice(0, 200)); return "refused" }
  return "sent"
}

const json = (body, status = 200) => Response.json(body, { status, headers: { "cache-control": "no-store" } })
export const GET = () => json({ key: keys()?.publicKey || null })
export async function POST(request) {
  const k = keys(); if (!k) return json({ error: "alerts are not set up" }, 503)
  let b; try { const s = await request.text(); if (s.length > 4000) throw 0; b = JSON.parse(s) } catch { return json({ error: "bad request" }, 400) }
  if (!b || !ID.test(b.t) || !seatOk(b.seat)) return json({ error: "bad request" }, 400)
  if (b.op === "seal" && goodSub(b.sub)) return json({ push: seal(k, { sub: { endpoint: b.sub.endpoint, keys: { p256dh: b.sub.keys.p256dh, auth: b.sub.keys.auth } }, t: b.t, seat: b.seat }) })
  if (b.op === "turn" && TABLE.test(b.table) && TURN.test(b.key)) {
    try { return json({ result: await turn(k, b) }) } catch (e) { console.error("alert failed", e.message); return json({ error: "try again" }, 502) }
  }
  return json({ error: "bad request" }, 400)
}
