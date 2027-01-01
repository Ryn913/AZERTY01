import { useEffect, useRef } from 'react'
import { Outlet, useLocation } from 'react-router'
import { BottomNav } from './BottomNav'
import { UpdatePrompt } from './UpdatePrompt'

export function Layout() {
  const { pathname, hash } = useLocation()
  const mainRef = useRef<HTMLElement>(null)
  const previousPathname = useRef(pathname)

  // Après un changement d'écran, le lecteur d'écran annonce le nouveau titre,
  // ou la partie demandée par le lien, par exemple « /reglages#compte ».
  useEffect(() => {
    if (previousPathname.current === pathname) return
    previousPathname.current = pathname
    const part = hash && document.getElementById(hash.slice(1))
    if (part) {
      part.scrollIntoView()
      part.focus({ preventScroll: true })
    } else {
      mainRef.current?.querySelector('h1')?.focus()
    }
  }, [pathname, hash])

  return (
    <div className="flex min-h-dvh flex-col">
      <header className="mx-auto w-full max-w-xl px-5 pt-5 font-semibold text-slate">
        Ramadan en famille
      </header>
      <main ref={mainRef} className="mx-auto w-full max-w-xl flex-1 px-5 py-6">
        <Outlet />
      </main>
      <div className="sticky bottom-0">
        <UpdatePrompt />
        <BottomNav />
      </div>
    </div>
  )
}
