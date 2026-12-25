// Phones cut a page's connections when its app goes to the background, often without telling the page. The database
// library can then sit on a dead connection for a minute or more, so coming back starts a new one at once.
const AWAY = 3000, WAITS = [5000, 8000, 12000, 20000, 30000]
// restart: drops the connection and opens a new one. stale: whether anything on the page is still behind the server.
export function keepAwake({ restart, stale, page = document, win = window, now = Date.now }) {
  let left = page.hidden ? now() : 0, timer = null, tries = 0
  const go = async () => {
    clearTimeout(timer); timer = null
    if (page.hidden) return
    await restart().catch(() => {})
    clearTimeout(timer)
    // The new connection can land on a dead one that the browser still holds, so look again.
    if (tries < WAITS.length) timer = setTimeout(() => { if (stale()) go() }, WAITS[tries++])
  }
  const back = () => { tries = 0; return go() }
  page.addEventListener("visibilitychange", () => {
    if (page.hidden) { left = now(); clearTimeout(timer); return }
    if (left && now() - left >= AWAY) back()
    left = 0
  })
  win.addEventListener("pageshow", (e) => { if (e.persisted) back() })
  win.addEventListener("online", back)
}
