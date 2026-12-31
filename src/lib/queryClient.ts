import { QueryClient } from '@tanstack/react-query'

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
