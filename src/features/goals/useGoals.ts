import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { PERSONAL_DATA } from '../../lib/queryClient'

const goalsKey = (userId: string) => [PERSONAL_DATA, userId, 'goals']

/** Les objectifs personnels de la personne connectée. */
export function useGoals(userId: string) {
  return useQuery({
    queryKey: goalsKey(userId),
    queryFn: async () => (await import('./goals')).readGoals(userId),
    // L'avancée a pu être notée sur un autre appareil.
    staleTime: 0,
    networkMode: 'always',
    refetchOnReconnect: true,
  })
}

/** Change un objectif, puis relit la liste. Chaque changement peut être refait sans risque. */
export function useGoalChange(userId: string) {
  const queryClient = useQueryClient()
  const queryKey = goalsKey(userId)

  return useMutation({
    mutationFn: async (change: (goals: typeof import('./goals')) => Promise<void>) => {
      const goals = await import('./goals')
      await change(goals)
      return goals.readGoals(userId)
    },
    networkMode: 'always',
    onSuccess: async (goals) => {
      // Une lecture commencée avant le changement donnerait l'ancienne liste.
      await queryClient.cancelQueries({ queryKey })
      queryClient.setQueryData(queryKey, goals)
    },
    // Le changement est peut-être fait quand même, ou l'accord a été retiré sur un autre appareil.
    // Sans attendre la relecture : hors ligne, elle fait plusieurs essais, et le message tarderait.
    onError: () => void queryClient.invalidateQueries({ queryKey: [PERSONAL_DATA, userId] }),
  })
}
