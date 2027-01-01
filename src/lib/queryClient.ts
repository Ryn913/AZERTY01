import { onlineManager, QueryClient } from '@tanstack/react-query'

/** Au-delà, on considère que la base ne répond pas. Compte tous les essais. */
const MAX_WAIT_MS = 10_000

/**
 * Attend une réponse de la base, puis abandonne. Le signal seul ne suffit pas : avant sa demande,
 * le client Supabase peut passer 30 secondes ou plus à renouveler l'accès d'une personne connectée.
 */
export function withMaxWait<T>(ask: (signal: AbortSignal) => PromiseLike<T>) {
  const signal = AbortSignal.timeout(MAX_WAIT_MS)
  const tooLate = new Promise<never>((_resolve, reject) => {
    signal.addEventListener('abort', () => reject(signal.reason as Error))
  })
  return Promise.race([ask(signal), tooLate])
}

/**
 * Début de la clé des données d'une personne, suivi de son identifiant. Elles sont relues
 * ou oubliées toutes ensemble, par exemple à la déconnexion.
 */
export const PERSONAL_DATA = 'personal'

// Au départ, TanStack Query se croit toujours connecté : sans cela, ouvrir l'application
// hors ligne afficherait une panne du serveur.
onlineManager.setOnline(navigator.onLine)

export function createQueryClient() {
  return new QueryClient({
    defaultOptions: {
      queries: {
        // Évite de relire la base à chaque changement d'écran.
        staleTime: 5 * 60_000,
        // Le client Supabase refait déjà plusieurs essais.
        retry: false,
      },
    },
  })
}
