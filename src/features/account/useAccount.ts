import { useQuery } from '@tanstack/react-query'
import { PERSONAL_DATA } from '../../lib/queryClient'

export const ACCOUNT_KEY = ['account']
export const profileKey = (userId: string | undefined) => [PERSONAL_DATA, userId, 'profile']

/** Google vient de ramener la personne, avec un code ou avec une erreur si elle a refusé. */
export const isBackFromGoogle = () => /[?&#](code|error)=/.test(window.location.href)

/** Le compte connecté sur cet appareil, ou `null`. */
export function useAccount() {
  return useQuery({
    queryKey: ACCOUNT_KEY,
    queryFn: async () => {
      // Lue tout de suite : changer d'écran pendant le chargement effacerait le code de Google.
      const url = window.location.href
      return (await import('./session')).readAccount(url)
    },
    // La session est gardée sur l'appareil : la relire est rapide et marche hors ligne.
    staleTime: 0,
    networkMode: 'always',
    refetchOnReconnect: true,
  })
}

/** Le prénom et l'accord de la personne connectée. Attend qu'elle soit connue. */
export function useProfile(userId: string | undefined) {
  return useQuery({
    queryKey: profileKey(userId),
    queryFn: async () => (await import('./profile')).readProfile(userId!),
    enabled: userId !== undefined,
    // Hors ligne, le dit tout de suite au lieu d'attendre.
    networkMode: 'always',
    refetchOnReconnect: true,
  })
}
