import { NavLink } from 'react-router'

const items = [
  {
    to: '/',
    label: 'Aujourd’hui',
    icon: 'M3 18h18M7 18a5 5 0 0 1 10 0M12 6v3M4.5 10.5l2 2M19.5 10.5l-2 2',
  },
  {
    to: '/mois',
    label: 'Mois',
    icon: 'M5 6h14v14H5zM5 11h14M9 3v5M15 3v5',
  },
  {
    to: '/famille',
    label: 'Ma famille',
    icon: 'M6 8a3 3 0 1 0 6 0 3 3 0 1 0-6 0M3 19a6 6 0 0 1 12 0M15 5.2a3 3 0 0 1 0 5.6M17.5 13.8A6 6 0 0 1 21 19',
  },
  {
    to: '/reglages',
    label: 'Réglages',
    icon: 'M4 8h8M18 8h2M4 16h2M12 16h8M12 8a3 3 0 1 0 6 0 3 3 0 1 0-6 0M6 16a3 3 0 1 0 6 0 3 3 0 1 0-6 0',
  },
]

export function BottomNav() {
  return (
    <nav aria-label="Navigation principale" className="bg-night">
      {/* Tailles limitées par la largeur (vw) : la barre reste entière avec un texte très agrandi. */}
      <ul className="mx-auto flex max-w-xl">
        {items.map(({ to, label, icon }) => (
          <li key={to} className="flex-1">
            <NavLink
              to={to}
              end
              className="group flex flex-col items-center gap-1 pt-2 pb-3 text-[min(1rem,4vw)] text-moon -outline-offset-4 aria-[current=page]:font-bold aria-[current=page]:text-white"
            >
              {/* L'écran actif se reconnaît à la forme (demi-soleil), pas seulement à la couleur. */}
              <span className="flex h-[min(2rem,10vw)] w-[min(4rem,20vw)] items-end justify-center rounded-t-full group-aria-[current=page]:bg-saffron group-aria-[current=page]:text-night">
                <svg
                  viewBox="0 0 24 24"
                  className="size-3/4 max-w-[7.5vw]"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  aria-hidden="true"
                >
                  <path d={icon} />
                </svg>
              </span>
              {label}
            </NavLink>
          </li>
        ))}
      </ul>
    </nav>
  )
}
