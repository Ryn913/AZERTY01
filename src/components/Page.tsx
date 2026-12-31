import { useEffect, type ReactNode } from 'react'

type PageProps = {
  title: string
  children: ReactNode
}

export function Page({ title, children }: PageProps) {
  useEffect(() => {
    document.title = `${title} – Ramadan en famille`
  }, [title])

  return (
    <>
      {/* tabIndex -1 : Layout place le focus ici après un changement d'écran. */}
      <h1 tabIndex={-1} className="text-[min(1.875rem,13vw)] leading-tight font-bold outline-none">
        {title}
      </h1>
      <div className="mt-4 text-lg text-slate">{children}</div>
    </>
  )
}
