import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { PERSONAL_DATA } from '../../lib/queryClient'
import { useListChange } from '../../lib/useListChange'
import { applyPartChange, type PartChange, type SharedGoal } from './parts'

/** Les changements des proches apparaissent sans rien toucher, tant que l'écran est ouvert. */
const REFRESH_MS = 30_000

const sharedGoalsKey = (userId: string, familyId: string) => [PERSONAL_DATA, userId, 'sharedGoals', familyId]

/** Les objectifs du groupe familial. */
export function useSharedGoals(userId: string, familyId: string) {
  return useQuery({
    queryKey: sharedGoalsKey(userId, familyId),
    queryFn: async () => (await import('./sharedGoalsData')).readSharedGoals(familyId),
    staleTime: 0,
    networkMode: 'always',
    refetchOnReconnect: true,
    refetchInterval: REFRESH_MS,
  })
}

/** Crée, modifie ou supprime un objectif du groupe, puis relit la liste. */
export function useSharedGoalChange(userId: string, familyId: string) {
  const queryClient = useQueryClient()
  const queryKey = sharedGoalsKey(userId, familyId)

  return useMutation({
    mutationFn: async (change: (goals: typeof import('./sharedGoalsData')) => Promise<void>) => {
      const goals = await import('./sharedGoalsData')
      await change(goals)
      return goals.readSharedGoals(familyId)
    },
    networkMode: 'always',
    onSuccess: async (goals) => {
      // Une lecture commencée avant le changement donnerait l'ancienne liste.
      await queryClient.cancelQueries({ queryKey })
      queryClient.setQueryData(queryKey, goals)
    },
    // C'est peut-être fait quand même, ou le groupe a changé de propriétaire.
    onError: () => void queryClient.invalidateQueries({ queryKey: [PERSONAL_DATA, userId] }),
  })
}

/** Prend, coche ou rend une part. */
export function usePartChange(userId: string, familyId: string, onDone?: (change: PartChange) => void) {
  return useListChange<SharedGoal[], PartChange>({
    userId,
    queryKey: sharedGoalsKey(userId, familyId),
    save: async (change) => (await import('./sharedGoalsData')).changePart(change),
    apply: applyPartChange,
    onDone,
  })
}
