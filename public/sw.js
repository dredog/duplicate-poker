// Shows "your turn" alerts when the game is in the background. It does not cache anything.
self.addEventListener("install", () => self.skipWaiting())
self.addEventListener("activate", (e) => e.waitUntil(self.clients.claim()))
self.addEventListener("push", (e) => {
  let d = {}; try { d = e.data.json() } catch { /* shown without details */ }
  // Every push has to show something, or Safari takes the permission away. A repeat of the same turn, or one that
  // arrives when the game is already on screen, is shown without a sound.
  e.waitUntil((async () => {
    const [old, pages] = await Promise.all([self.registration.getNotifications(), self.clients.matchAll({ type: "window" })])
    const quiet = pages.some((c) => c.visibilityState === "visible") || old.some((n) => n.data?.turn && n.data.turn === d.turn)
    await self.registration.showNotification(d.title || "It's your turn", {
      body: d.body || "Tap to play.", tag: "turn", icon: "/icon-192.png", badge: "/badge.png", data: { t: d.t, turn: d.turn },
      ...(quiet ? { silent: true } : { renotify: true, vibrate: [200, 100, 200] }),
    })
  })())
})
self.addEventListener("notificationclick", (e) => {
  e.notification.close()
  const t = e.notification.data?.t || ""
  e.waitUntil((async () => {
    const pages = await self.clients.matchAll({ type: "window" }), there = pages.find((c) => new URL(c.url).hash === "#" + t), page = there || pages[0]
    if (!page) return self.clients.openWindow("/#" + t)
    await page.focus()
    if (!there) page.postMessage({ open: t })
  })())
})
