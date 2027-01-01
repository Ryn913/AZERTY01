import { useQuery } from '@tanstack/react-query'
import { PERSONAL_DATA } from '../../lib/queryClient'

export const familyKey = (userId: string) => [PERSONAL_DATA, userId, 'family']

/** Le groupe de la personne connectée, ou `null`. */
export function useFamily(userId: string) {
  return useQuery({
    queryKey: familyKey(userId),
    queryFn: async () => (await import('./family')).readFamily(),
    // Un proche a pu rejoindre le groupe depuis.
    staleTime: 0,
    networkMode: 'always',
    refetchOnReconnect: true,
  })
}
