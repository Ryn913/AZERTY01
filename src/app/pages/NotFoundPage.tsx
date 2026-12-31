import { Link } from 'react-router'
import { Page } from '../../components/Page'

export function NotFoundPage() {
  return (
    <Page title="Page introuvable">
      <p>Cette adresse n’existe pas ou a changé.</p>
      <Link
        to="/"
        className="mt-6 inline-block rounded-lg bg-night px-5 py-3 font-semibold text-white outline-night"
      >
        Voir les horaires du jour
      </Link>
    </Page>
  )
}
