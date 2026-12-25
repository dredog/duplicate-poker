import test from "node:test"
import assert from "node:assert/strict"
import { keepAwake } from "../src/store/wake.js"

const settle = () => new Promise((ok) => setImmediate(ok))
function setup(t, stale = () => false) {
  t.mock.timers.enable({ apis: ["setTimeout", "Date"], now: 1e6 })
  const page = Object.assign(new EventTarget(), { hidden: false }), win = new EventTarget(), s = { restarts: 0 }
  keepAwake({ restart: async () => { s.restarts++ }, stale, page, win })
  const show = async (hidden) => { page.hidden = hidden; page.dispatchEvent(new Event("visibilitychange")); await settle() }
  return { s, win, show, pass: async (ms) => { t.mock.timers.tick(ms); await settle() } }
}

test("coming back from another app starts a new connection, a quick glance away does not", async (t) => {
  const { s, show, pass } = setup(t)
  await show(true); await pass(1000); await show(false); assert.equal(s.restarts, 0)
  await show(true); await pass(20000); assert.equal(s.restarts, 0); await show(false); assert.equal(s.restarts, 1)
  await pass(60000); assert.equal(s.restarts, 1)
})
test("it tries again while the page is behind, and not while it is hidden", async (t) => {
  let behind = true
  const { s, show, pass } = setup(t, () => behind)
  await show(true); await pass(20000); await show(false); assert.equal(s.restarts, 1)
  await pass(5000); assert.equal(s.restarts, 2)
  await show(true); await pass(60000); assert.equal(s.restarts, 2)
  await show(false); assert.equal(s.restarts, 3)
  behind = false; await pass(60000); assert.equal(s.restarts, 3)
})
test("getting the network back starts a new connection", async (t) => {
  const { s, win } = setup(t)
  win.dispatchEvent(new Event("online")); await settle(); assert.equal(s.restarts, 1)
})
