import { useEffect } from "react"
// Reload a waiting page when the site has been updated since it was opened, so that everyone starts on the same version.
const build = (html) => (html.match(/assets\/index-[\w-]+\.js/) || [])[0]
export function useFreshPage(on) {
  useEffect(() => {
    if (!on) return
    const mine = build([...document.scripts].map((s) => s.src).join(" "))
    const look = async () => {
      try {
        const now = build(await (await fetch("/", { cache: "no-store" })).text())
        // Once for each new version, in case an old copy is still being served.
        if (mine && now && now !== mine && sessionStorage.getItem("dp.build") !== now) { sessionStorage.setItem("dp.build", now); location.reload() }
      } catch { /* offline: try again next time */ }
    }
    look(); const i = setInterval(look, 60000); return () => clearInterval(i)
  }, [on])
}
