import { onlineManager, QueryClient } from '@tanstack/react-query'

/** Au-delà, on considère que la base ne répond pas. Compte tous les essais. */
export const MAX_WAIT_MS = 10_000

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
