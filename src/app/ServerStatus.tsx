import { useQuery } from '@tanstack/react-query'

/** Au-delà, on considère que la base ne répond pas. Compte tous les essais. */
const MAX_WAIT_MS = 10_000

/** Fait une petite lecture que tout le monde a le droit de faire, même sans compte. */
async function readDatabase() {
  // Chargé à part : les horaires s'affichent sans attendre ce fichier.
  const { getSupabase } = await import('../lib/supabase')
  await getSupabase()
    .from('daily_contents')
    .select('day_number')
    .limit(1)
    .abortSignal(AbortSignal.timeout(MAX_WAIT_MS))
    .throwOnError()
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
    <div role="status">
      {isDown && (
        <div className="mt-8 rounded-lg border border-moon bg-white p-5 text-night">
          <p className="font-semibold">Notre serveur ne répond pas pour le moment.</p>
          <p className="mt-1">Les horaires restent disponibles.</p>
          <button
            type="button"
            aria-disabled={isFetching}
            onClick={() => {
              if (!isFetching) void refetch()
            }}
            className="mt-2 py-[0.625em] font-semibold underline underline-offset-4"
          >
            {isFetching ? 'Nouvel essai…' : 'Réessayer'}
          </button>
        </div>
      )}
    </div>
  )
}
