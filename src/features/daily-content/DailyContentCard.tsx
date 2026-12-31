import { useQuery } from '@tanstack/react-query'
import type { ReactNode } from 'react'
import { RetryMessage } from '../../components/RetryMessage'
import { loadContent, readContent, type DailyContent } from './dailyContent'
import { ReportForm } from './ReportForm'

const TITLE = 'mt-8 text-lg font-bold'
const TEXT = 'mt-2 whitespace-pre-line'
const SOURCE = 'mt-2 text-base text-slate'

function Content({ content }: { content: DailyContent }) {
  return (
    <article className="wrap-break-word text-night">
      <h3 className={TITLE}>Verset</h3>
      <blockquote>
        <p lang="ar" dir="rtl" className="mt-2 text-[1.75rem] leading-loose whitespace-pre-line">
          {content.verse_text}
        </p>
        <p className={TEXT}>{content.verse_translation}</p>
      </blockquote>
      <p className={SOURCE}>{content.verse_ref}</p>

      <h3 className={TITLE}>Hadith</h3>
      <blockquote>
        <p className={TEXT}>{content.hadith_text}</p>
      </blockquote>
      <p className={SOURCE}>Source : {content.hadith_source}</p>
      <p className="text-base text-slate">Degré : {content.hadith_grade}</p>

      <h3 className={TITLE}>Explication</h3>
      <p className={TEXT}>{content.explanation}</p>

      <div className="mt-8 rounded-2xl border-2 border-saffron bg-white p-5">
        <h3 className="text-lg font-bold">Action du jour</h3>
        <p className={TEXT}>{content.action}</p>
      </div>
    </article>
  )
}

type DailyContentCardProps = {
  day: number
  /** Ce qui suit la fiche, quand elle est affichée. */
  children?: (content: DailyContent) => ReactNode
}

/** Affiche la fiche d'un jour de Ramadan (1 à 30). */
export function DailyContentCard({ day, children }: DailyContentCardProps) {
  const { data, fetchStatus, errorUpdateCount, refetch } = useQuery({
    queryKey: ['daily-content', day],
    queryFn: () => readContent(day),
    // La copie de l'appareil s'affiche tout de suite, puis la base la remplace si elle répond.
    initialData: () => loadContent(day) ?? undefined,
    initialDataUpdatedAt: 0,
  })

  const message = () => {
    if (data === null) return <p>La fiche de ce jour n’est pas disponible pour le moment.</p>
    if (fetchStatus === 'paused') {
      return <p>Pas de connexion Internet. La fiche s’affichera dès son retour.</p>
    }
    // Reste vrai pendant un nouvel essai : le message ne clignote pas et le bouton garde le focus.
    if (errorUpdateCount > 0) {
      return (
        <RetryMessage
          title="Le contenu du jour n’a pas pu être chargé."
          isRetrying={fetchStatus === 'fetching'}
          onRetry={refetch}
        />
      )
    }
    return <p>Chargement…</p>
  }

  return (
    <>
      <div role="status" className="mt-4">
        {!data && message()}
      </div>
      {data && (
        <>
          <Content content={data} />
          {children?.(data)}
          <ReportForm key={day} day={day} />
        </>
      )}
    </>
  )
}
