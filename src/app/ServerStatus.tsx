import { useQuery } from '@tanstack/react-query'
import { RetryMessage } from '../components/RetryMessage'
import { withMaxWait } from '../lib/queryClient'

/** Fait une petite lecture que tout le monde a le droit de faire, même sans compte. */
async function readDatabase() {
  // Chargé à part : les horaires s'affichent sans attendre ce fichier.
  const { getSupabase } = await import('../lib/supabase')
  await withMaxWait((signal) =>
    getSupabase().from('daily_contents').select('day_number').limit(1).abortSignal(signal).throwOnError(),
  )
  return true
}

/**
 * Prévient si la base ne répond pas. Ne montre rien quand tout va bien, ni hors ligne :
 * TanStack Query attend alors le retour d'Internet.
 */
export function ServerStatus() {
  const { isSuccess, isFetching, errorUpdateCount, refetch } = useQuery({
    queryKey: ['server-status'],
    queryFn: readDatabase,
  })
  // Reste vrai pendant un nouvel essai : le message ne clignote pas et le bouton garde le focus.
  const isDown = !isSuccess && errorUpdateCount > 0

  return (
    <div role="status" className="mt-8">
      {isDown && (
        <RetryMessage
          title="Notre serveur ne répond pas pour le moment."
          isRetrying={isFetching}
          onRetry={refetch}
        />
      )}
    </div>
  )
}
