import test from "node:test"
import assert from "node:assert/strict"
import { createECDH, randomBytes, createHash } from "node:crypto"
import ece from "http_ece"
import { dailyOn, SCHEDULED } from "../src/schedule.js"
import { alertsDue } from "../src/engine/alerts.js"
import { tableKey } from "../src/engine/tournament.js"
import { keys, seal, unseal, goodSub, GET, POST } from "../api/alerts.js"

const SECRET = "a test secret that is long enough to use"
const phone = createECDH("prime256v1"); phone.generateKeys()
const auth = randomBytes(16)
const sub = { endpoint: "https://fcm.googleapis.com/fcm/send/abc", keys: { p256dh: phone.getPublicKey("base64url"), auth: auth.toString("base64url") } }
const post = async (body) => { const r = await POST(new Request("https://x/api/alerts", { method: "POST", body: JSON.stringify(body) })); return { status: r.status, ...(await r.json()) } }

// A stand-in for the database and the push service.
let db, pushes, refuse
globalThis.fetch = async (url, opt) => {
  if (opt?.method === "POST") { pushes.push({ url, ...opt }); return new Response("", { status: refuse || 201 }) }
  const path = decodeURIComponent(new URL(url).pathname.split("/documents/")[1])
  return db[path] ? Response.json({ fields: db[path] }) : new Response("", { status: 404 })
}
async function game({ t, hid = 1, acts = {}, startAt = Date.now() - 60e3, seat = 3 }) {
  process.env.ALERT_SECRET = SECRET; pushes = []; refuse = 0
  const { push } = await post({ op: "seal", sub, t, seat })
  db = {
    [`tourneys/${t}`]: { name: { stringValue: "Test Night" }, startAt: { integerValue: String(startAt) } },
    [`tourneys/${t}/slots/${seat}`]: { push: { stringValue: push }, hid: { integerValue: String(hid) } },
    [`tourneys/${t}/logs/o1t0`]: { acts: { mapValue: { fields: acts } } },
  }
  return { op: "turn", t, seat, table: "o1t0", key: "h2_4" }
}

test("without a long enough secret there are no alerts", async () => {
  delete process.env.ALERT_SECRET; assert.equal((await (GET()).json()).key, null); assert.equal((await post({ op: "seal" })).status, 503)
  assert.equal(keys("short"), null)
})
test("the keys come from the secret and nothing else", () => {
  const a = { ...keys(SECRET) }, b = { ...keys(SECRET + "x") }; assert.deepEqual({ ...keys(SECRET) }, a); assert.notEqual(a.publicKey, b.publicKey)
  assert.equal(Buffer.from(a.publicKey, "base64url").length, 65); assert.equal(Buffer.from(a.privateKey, "base64url").length, 32)
  const s = seal(a, { x: 1 }); assert.deepEqual(unseal(a, s), { x: 1 }); assert.equal(unseal(b, s), null); assert.equal(unseal(a, s.slice(0, -4) + "AAAA"), null)
})
test("only browsers' push services are accepted", () => {
  const at = (endpoint) => goodSub({ ...sub, endpoint })
  for (const u of ["https://fcm.googleapis.com/fcm/send/x", "https://web.push.apple.com/x", "https://updates.push.services.mozilla.com/wpush/v2/x", "https://wns2-by3p.notify.windows.com/w/?token=x"]) assert.ok(at(u), u)
  for (const u of ["http://fcm.googleapis.com/x", "https://evil.com/x", "https://evilpush.apple.com/x", "https://push.apple.com.evil.com/x", "https://fcm.googleapis.com:8080/x", "https://u@evil.com/fcm.googleapis.com", "nope"]) assert.ok(!at(u), u)
})
test("a player who is away gets one urgent alert the phone can read", async () => {
  const ask = await game({ t: "ta" })
  assert.equal((await post(ask)).result, "sent"); assert.equal((await post(ask)).result, "already sent"); assert.equal(pushes.length, 1)
  const p = pushes[0], h = Object.fromEntries(Object.entries(p.headers).map(([k, v]) => [k.toLowerCase(), v]))
  assert.equal(h.urgency, "high"); assert.equal(+h.ttl, 60); assert.match(h.topic, /^[\w-]{32}$/); assert.match(h.authorization, /^vapid t=/)
  const text = JSON.parse(ece.decrypt(p.body, { version: "aes128gcm", privateKey: phone, authSecret: auth.toString("base64url") }))
  assert.equal(text.title, "It's your turn"); assert.match(text.body, /^Test Night/); assert.equal(text.t, "ta")
  // The signature checks out against the public key that the phone subscribed with.
  const [head, claims, sig] = h.authorization.match(/t=([^,]+)/)[1].split("."), pub = Buffer.from(keys(SECRET).publicKey, "base64url")
  const key = await crypto.subtle.importKey("raw", pub, { name: "ECDSA", namedCurve: "P-256" }, false, ["verify"])
  assert.ok(await crypto.subtle.verify({ name: "ECDSA", hash: "SHA-256" }, key, Buffer.from(sig, "base64url"), Buffer.from(head + "." + claims)))
  assert.equal(JSON.parse(Buffer.from(claims, "base64url")).aud, "https://fcm.googleapis.com")
})
test("no alert when it isn't needed", async () => {
  assert.equal((await post(await game({ t: "tb", hid: 0 }))).result, "not away")
  assert.equal((await post(await game({ t: "tc", acts: { h2_4: { stringValue: "c" } } }))).result, "already played")
  assert.equal((await post(await game({ t: "td", startAt: Date.now() + 60e3 }))).result, "not running")
  assert.equal((await post(await game({ t: "te", startAt: Date.now() - 9 * 3600e3 }))).result, "not running")
  // An address copied from another seat or tournament doesn't work.
  const ask = await game({ t: "tf" }); db["tourneys/tf/slots/4"] = db["tourneys/tf/slots/3"]
  assert.equal((await post({ ...ask, seat: 4 })).result, "no address"); assert.equal(pushes.length, 0)
})
test("events whose saved actions carry a prefix get alerts too", async () => {
  const ask = { ...(await game({ t: "th" })), table: tableKey(0, 2, "n"), key: "h0_1" }; assert.equal(ask.table, "no0t2")
  assert.equal((await post(ask)).result, "sent")
  const text = JSON.parse(ece.decrypt(pushes[0].body, { version: "aes128gcm", privateKey: phone, authSecret: auth.toString("base64url") })); assert.match(text.title, /has started/)
  assert.equal((await post({ ...ask, table: tableKey(10, 2, "n") })).result, "sent")
})
test("official tournaments, which are not in the database, get alerts too", async (c) => {
  for (const event of [SCHEDULED[0], dailyOn("2026-12-25"), dailyOn("2027-07-04")]) {
    c.mock.timers.enable({ apis: ["Date"], now: event.startAt + 3600e3 }) // an hour in, already the next day in UTC
    const ask = { ...(await game({ t: event.id })), table: tableKey(1, 0, event.rev) }; delete db["tourneys/" + event.id]
    assert.equal((await post(ask)).result, "sent", event.id); c.mock.timers.reset()
  }
})
test("a refused alert can be tried again, and nonsense is turned away", async () => {
  const ask = await game({ t: "tg" }); refuse = 500; assert.equal((await post(ask)).result, "refused"); refuse = 0; assert.equal((await post(ask)).result, "sent")
  for (const bad of [{ ...ask, t: "../x" }, { ...ask, seat: "3" }, { ...ask, table: "result" }, { ...ask, key: "x" }, { op: "seal", t: "a", seat: 1, sub: { endpoint: "https://evil.com" } }, null, []]) assert.equal((await post(bad)).status, 400)
})

// Who asks. Seat 0 (Ann) and seat 6 (Bob) sit alone at tables 0 and 1, seat 7 (Cat) with Bob.
const table = (key, ids, id, turn) => ({ key, spec: { seats: ids.map((i) => ({ id: i })) }, run: { waiting: turn && { id, key: turn } } })
const gone = { push: "x", hid: 5 }, who = { push: "x", hid: 0 }
test("a page asks for its own table, for one it helps, and for the start of an orbit elsewhere", () => {
  const res = { current: { tables: [table("o1t0", [0, 1], 0, "h2_3"), table("o1t1", [6, 7], 6, "h0_1")] } }, all = { 0: gone, 6: who, 7: {} }
  const ask = (...a) => alertsDue(res, ...a).map((d) => [d.seat, d.after])
  assert.deepEqual(ask(all, 0, true, ["o1t0"], 9e5), [[0, 300]], "her own page, still running in the background")
  assert.deepEqual(ask(all, 6, false, ["o1t1", "o1t0"], 9e5), [[0, 300]], "the page that helps out at her table asks at once")
  assert.deepEqual(ask(all, 7, false, ["o1t1"], 9e5), [], "a page that doesn't follow her table can't know")
  assert.equal(ask(all, 7, false, ["o1t1"], 1000).length, 1, "but it knows whose turn starts the orbit")
  assert.deepEqual(ask({ ...all, 6: gone }, 7, false, ["o1t1"], 9e5), [[6, 300]], "someone at the same table asks at once")
  assert.deepEqual(ask({ 0: who, 6: who, 7: {} }, 7, false, null, 0), [], "nobody is away")
})
