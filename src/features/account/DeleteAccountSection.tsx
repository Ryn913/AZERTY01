import { useMutation, useQueryClient } from '@tanstack/react-query'
import { Link } from 'react-router'

const DELETE_KEY = ['delete-account']

/** Supprimer son compte : il faut ouvrir, lire, puis confirmer. */
export function DeleteAccountSection({ onErased }: { onErased: () => void }) {
  const queryClient = useQueryClient()
  const { mutate, isPending, error } = useMutation({
    mutationKey: DELETE_KEY,
    mutationFn: async () => (await import('./profile')).deleteAccount(),
    networkMode: 'always',
    onSuccess: onErased,
  })
  const isOwner = error !== null && 'code' in error && error.code === 'OWNER_CANNOT_LEAVE'

  return (
    <details className="mt-6">
      <summary className="cursor-pointer py-3 font-semibold text-night">Supprimer mon compte</summary>
      <p>
        Le compte sera effacé, avec le prénom, les accords, les objectifs personnels et les lectures notées.
        Il ne sera pas possible de les retrouver.
      </p>
      <p className="mt-3">
        Ce qui a été fait pour le groupe familial reste, sans nom&nbsp;: les parts déjà lues, les menus et les
        courses.
      </p>
      <p className="mt-3">
        Pour garder une copie, appuyer d’abord sur «&nbsp;Télécharger mes données&nbsp;».
      </p>
      <div role="alert">
        {error && !isPending && (
          <p className="mt-3 font-semibold text-night">
            {isOwner ? (
              <>
                Ce compte est propriétaire du groupe familial. Il faut d’abord donner le groupe à un autre
                membre, ou le supprimer, dans{' '}
                <Link to="/famille" className="underline underline-offset-4">
                  Ma famille
                </Link>
                .
              </>
            ) : (
              'La suppression n’est pas confirmée. Vérifier la connexion Internet, puis réessayer.'
            )}
          </p>
        )}
      </div>
      <button
        type="button"
        aria-disabled={isPending}
        onClick={() => {
          if (queryClient.isMutating({ mutationKey: DELETE_KEY }) === 0) mutate()
        }}
        className="mt-3 rounded-lg border-2 border-night px-5 py-3 font-semibold text-night"
      >
        {isPending ? 'Suppression…' : 'Supprimer définitivement'}
      </button>
    </details>
  )
}
