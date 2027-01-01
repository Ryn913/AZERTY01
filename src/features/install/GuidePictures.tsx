import type { ReactNode } from 'react'

// Dessins simplifiés des écrans du téléphone. Le texte de chaque étape dit déjà tout : les lecteurs
// d'écran les ignorent, et leur taille en pixels ne suit pas celle du texte.

const ICONS = {
  share: 'M12 15V3M8 7l4-4 4 4M8 10H5v11h14V10h-3',
  more: 'M5 12h.01M12 12h.01M19 12h.01',
  pageMenu: 'M4 7h16M4 12h16M4 17h10',
  dots: 'M12 5v.01M12 12v.01M12 19v.01',
  addToHome: 'M5 4h14a1 1 0 0 1 1 1v14a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V5a1 1 0 0 1 1-1zM12 8v8M8 12h8',
}

export function GuideIcon({ name, className = 'size-[28px]' }: { name: keyof typeof ICONS; className?: string }) {
  const isDotted = name === 'more' || name === 'dots'
  return (
    <svg
      viewBox="0 0 24 24"
      className={`inline-block shrink-0 ${className}`}
      fill="none"
      stroke="currentColor"
      strokeWidth={isDotted ? 4 : 2}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d={ICONS[name]} />
    </svg>
  )
}

/** Entoure l'endroit où appuyer. */
const Target = ({ children }: { children: ReactNode }) => (
  <span className="flex items-center gap-[12px] rounded-lg bg-white p-[8px] font-semibold ring-4 ring-saffron">{children}</span>
)

const Screen = ({ children }: { children: ReactNode }) => (
  <div aria-hidden="true" className="mt-3 max-w-[320px] overflow-hidden rounded-2xl border-2 border-moon bg-white p-[16px] text-[16px]/[24px] text-night">
    {children}
  </div>
)

/** Une ligne de menu sans importance. */
const Line = ({ width }: { width: string }) => <span className={`my-[12px] block h-[12px] rounded-full bg-moon ${width}`} />

const AppIcon = () => <img src="/icon-192.png" alt="" className="size-[56px] shrink-0 rounded-xl" />

export function AddressBar({ button }: { button: 'share' | 'dots' }) {
  return (
    <Screen>
      <div className="flex items-center gap-[16px]">
        <span className="min-w-0 flex-1 truncate rounded-full bg-mist px-[16px] py-[8px]">{window.location.host}</span>
        <Target>
          <GuideIcon name={button} />
        </Target>
      </div>
    </Screen>
  )
}

export function MenuList({ label, icon }: { label: string; icon?: 'addToHome' }) {
  return (
    <Screen>
      <Line width="w-1/2" />
      <Line width="w-2/3" />
      <Target>
        {icon && <GuideIcon name={icon} />}
        {label}
      </Target>
      <Line width="w-2/5" />
    </Screen>
  )
}

export function Confirmation({ button }: { button: string }) {
  return (
    <Screen>
      <div className="flex items-center gap-[12px]">
        <AppIcon />
        <span className="min-w-0 font-semibold">Ramadan en famille</span>
      </div>
      <div className="mt-[16px] flex justify-end">
        <Target>{button}</Target>
      </div>
    </Screen>
  )
}

export function HomeScreen() {
  const other = <span className="size-[56px] rounded-xl bg-moon" />
  return (
    <Screen>
      <div className="flex justify-between gap-[12px]">
        {other}
        {other}
        <span className="flex flex-col items-center gap-[8px]">
          <span className="rounded-xl ring-4 ring-saffron">
            <AppIcon />
          </span>
          Ramadan
        </span>
      </div>
    </Screen>
  )
}
