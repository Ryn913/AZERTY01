import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { PERSONAL_DATA } from './queryClient'

type ListChangeOptions<List, Change> = {
  userId: string
  /** Où la liste est gardée. */
  queryKey: unknown[]
  save: (change: Change) => Promise<void>
  /** La liste après un changement accepté par la base, en attendant de la relire. */
  apply: (list: List, change: Change, now: string) => List
  onDone?: (change: Change) => void
}

/** Change une ligne d'une liste que plusieurs proches modifient en même temps, puis relit la liste. */
export function useListChange<List, Change extends object>(options: ListChangeOptions<List, Change>) {
  const { userId, queryKey, save, apply, onDone } = options
  const queryClient = useQueryClient()
  const [last, setLast] = useState<Change>()

  const { mutate, variables, isPending, isSuccess, isError, error } = useMutation({
    mutationKey: queryKey,
    mutationFn: save,
    networkMode: 'always',
    onSuccess: async (_data, change) => {
      // Une lecture commencée avant le changement donnerait l'ancienne liste.
      await queryClient.cancelQueries({ queryKey })
      queryClient.setQueryData<List>(queryKey, (list) => list && apply(list, change, new Date().toISOString()))
      onDone?.(change)
      // Si d'autres changements sont en cours, c'est le dernier qui relit la liste.
      if (queryClient.isMutating({ mutationKey: queryKey }) === 1) {
        void queryClient.invalidateQueries({ queryKey })
      }
    },
    // C'est peut-être fait quand même, un proche a changé la même ligne, ou l'essai vient de finir.
    // Sans attendre la relecture : hors ligne, elle fait plusieurs essais, et le message tarderait.
    onError: () => void queryClient.invalidateQueries({ queryKey: [PERSONAL_DATA, userId] }),
  })
  // La mise à jour de `variables` arrive un peu après le clic : sans `last`, une case cochée
  // reviendrait un instant en arrière.
  const isBusy = last !== undefined && (variables !== last || isPending)

  return {
    /** Envoie un changement, sauf si le précédent est encore en cours. */
    send: (change: Change) => {
      if (isBusy) return
      setLast(change)
      mutate(change)
    },
    /** Le changement en cours : l'écran peut déjà le montrer. */
    request: isBusy ? last : undefined,
    /** Le dernier changement envoyé, et ce qu'il est devenu. */
    last,
    isSuccess: isSuccess && !isBusy,
    isError: isError && !isBusy,
    error,
  }
}
