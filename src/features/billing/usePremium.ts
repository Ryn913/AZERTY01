import { useQuery } from '@tanstack/react-query'
import { PERSONAL_DATA } from '../../lib/queryClient'

export const premiumKey = (userId: string, familyId?: string) => [PERSONAL_DATA, userId, 'premium', familyId]

/** L'état Premium du groupe. Sans groupe, ne demande rien. */
export function usePremium(userId: string, familyId?: string) {
  return useQuery({
    queryKey: premiumKey(userId, familyId),
    queryFn: async () => (await import('./premium')).readPremium(),
    enabled: familyId !== undefined,
    // L'essai a pu commencer ou finir depuis.
    staleTime: 0,
    networkMode: 'always',
    refetchOnReconnect: true,
  })
}
