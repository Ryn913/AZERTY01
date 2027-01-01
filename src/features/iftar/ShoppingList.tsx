import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useId, useRef, useState, type FormEvent } from 'react'
import { RetryMessage } from '../../components/RetryMessage'
import { PERSONAL_DATA } from '../../lib/queryClient'
import { readRequiredText } from '../../lib/requiredText'
import { applyChange, sortItems, type Item, type ShoppingChange } from './shoppingItems'

/** Même limite que dans la base. */
const MAX_LABEL_LENGTH = 100
/** Les changements des proches apparaissent sans rien toucher. Au magasin, à deux, 30 secondes seraient longues. */
const REFRESH_MS = 10_000

/** Sans faire défiler : au magasin, la liste ne doit pas bouger sous le doigt. */
const quietFocus = (element: HTMLElement | null) => element?.focus({ preventScroll: true })

const shoppingKey = (userId: string, familyId: string) => [PERSONAL_DATA, userId, 'shopping', familyId]

type ShoppingListProps = { userId: string; familyId: string; canEdit: boolean }

/** La liste de courses du groupe : ajouter, cocher et retirer un article. */
export function ShoppingList({ userId, familyId, canEdit }: ShoppingListProps) {
  /** Le dernier article retiré. Son numéro permet de redire le même nom. */
  const [removed, setRemoved] = useState<{ label: string; number: number }>()
  const { data: items, isError, errorUpdateCount, isFetching, refetch } = useQuery({
    queryKey: shoppingKey(userId, familyId),
    queryFn: async () => (await import('./shopping')).readItems(familyId),
    staleTime: 0,
    networkMode: 'always',
    refetchOnReconnect: true,
    refetchInterval: REFRESH_MS,
  })

  if (!items) {
    return errorUpdateCount > 0 ? (
      <RetryMessage
        title="Impossible de lire la liste de courses pour le moment."
        isRetrying={isFetching}
        onRetry={refetch}
      />
    ) : (
      <p>Chargement…</p>
    )
  }

  return (
    <div className="wrap-anywhere">
      {canEdit && (
        <AddItem userId={userId} familyId={familyId} items={items} onAdded={() => setRemoved(undefined)} />
      )}
      {isError && (
        <p className="mt-4">La liste n’a pas pu être mise à jour. Vérifier la connexion Internet.</p>
      )}
      {items.length === 0 ? (
        <p className="mt-6">La liste est vide.</p>
      ) : (
        <ul className="mt-6 divide-y divide-moon border-y border-moon">
          {sortItems(items).map((item) => (
            <ItemRow
              key={item.id}
              userId={userId}
              familyId={familyId}
              item={item}
              canEdit={canEdit}
              onRemoved={() => setRemoved((last) => ({ label: item.label, number: (last?.number ?? 0) + 1 }))}
            />
          ))}
        </ul>
      )}
      {/* Sous la liste : au-dessus, il la décalerait sous le doigt. */}
      {removed && (
        <p
          key={removed.number}
          ref={quietFocus}
          tabIndex={-1}
          className="mt-4 font-semibold text-night outline-none"
        >
          «&nbsp;{removed.label}&nbsp;» est retiré.
        </p>
      )}
    </div>
  )
}

/** Change un article, puis relit la liste. */
function useShoppingChange(userId: string, familyId: string, onDone?: (change: ShoppingChange) => void) {
  const queryClient = useQueryClient()
  const queryKey = shoppingKey(userId, familyId)

  return useMutation({
    mutationKey: queryKey,
    mutationFn: async (change: ShoppingChange) => (await import('./shopping')).changeItem(familyId, change),
    networkMode: 'always',
    onSuccess: async (_data, change) => {
      // Une lecture commencée avant le changement donnerait l'ancienne liste.
      await queryClient.cancelQueries({ queryKey })
      queryClient.setQueryData<Item[]>(
        queryKey,
        (items) => items && applyChange(items, change, new Date().toISOString()),
      )
      onDone?.(change)
      // Si d'autres changements sont en cours, c'est le dernier qui relit la liste.
      if (queryClient.isMutating({ mutationKey: queryKey }) === 1) {
        void queryClient.invalidateQueries({ queryKey })
      }
    },
    // C'est peut-être fait quand même, un proche a retiré l'article, ou l'essai vient de finir.
    // Sans attendre la relecture : hors ligne, elle fait plusieurs essais, et le message tarderait.
    onError: () => void queryClient.invalidateQueries({ queryKey: [PERSONAL_DATA, userId] }),
  })
}

type AddItemProps = { userId: string; familyId: string; items: Item[]; onAdded: () => void }

function AddItem({ userId, familyId, items, onAdded }: AddItemProps) {
  const id = useId()
  const field = useRef<HTMLInputElement>(null)
  const add = useShoppingChange(userId, familyId, () => {
    if (field.current) field.current.value = ''
    onAdded()
  })
  const last = add.variables?.type === 'add' ? add.variables : undefined
  // Seule la liste relue fait foi, même si la réponse s'est perdue.
  const hasFailed = add.isError && !items.some((item) => item.id === last?.id)

  const send = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const label = readRequiredText(event.currentTarget, 'label')
    if (!label || add.isPending) return
    // Le clavier du téléphone reste ouvert pour l'article suivant.
    field.current?.focus()
    // Réessayer après une coupure garde le même identifiant : l'article n'est pas ajouté deux fois.
    const isRetry = add.isError && last?.label === label
    add.mutate({ type: 'add', id: isRetry ? last.id : crypto.randomUUID(), label })
  }

  return (
    <form onSubmit={send}>
      <label htmlFor={id} className="block font-semibold text-night">
        Ajouter un article
      </label>
      <div className="mt-2 flex flex-wrap gap-3">
        <input
          ref={field}
          id={id}
          name="label"
          type="text"
          required
          maxLength={MAX_LABEL_LENGTH}
          autoComplete="off"
          enterKeyHint="done"
          className="min-w-0 flex-[1_1_12rem] rounded-lg border-2 border-slate bg-white px-4 py-3 text-night"
        />
        <button
          type="submit"
          aria-disabled={add.isPending}
          className="rounded-lg bg-night px-5 py-3 font-semibold text-white outline-night"
        >
          {add.isPending ? 'Ajout…' : 'Ajouter'}
        </button>
      </div>
      <div role="status" className="sr-only">
        {add.isSuccess && `« ${last?.label} » est ajouté.`}
      </div>
      <div role="alert">
        {hasFailed && (
          <p className="mt-4 font-semibold text-night">
            L’ajout n’est pas confirmé. Vérifier la connexion Internet, puis réessayer.
          </p>
        )}
      </div>
    </form>
  )
}

type ItemRowProps = {
  userId: string
  familyId: string
  item: Item
  canEdit: boolean
  onRemoved: () => void
}

function ItemRow({ userId, familyId, item, canEdit, onRemoved }: ItemRowProps) {
  const change = useShoppingChange(userId, familyId, ({ type }) => {
    if (type === 'remove') onRemoved()
  })
  const [request, setRequest] = useState<ShoppingChange>()
  // `change` connaît la demande un peu après le clic : sans `request`, la case reviendrait un instant en arrière.
  const isBusy = request !== undefined && (change.variables !== request || change.isPending)
  // La case réagit tout de suite, même si le réseau est lent.
  const isChecked = isBusy && request.type === 'check' ? request.isChecked : item.checked_at !== null
  const send = (next: ShoppingChange) => {
    if (isBusy) return
    setRequest(next)
    change.mutate(next)
  }

  return (
    <li>
      <div className="flex flex-wrap items-start gap-x-4">
        <label className="flex min-w-0 flex-[1_1_10rem] items-start gap-3 py-4">
          <input
            type="checkbox"
            checked={isChecked}
            disabled={!canEdit}
            onChange={() => send({ type: 'check', id: item.id, isChecked: !isChecked })}
            className="mt-1 size-5 shrink-0 accent-night"
          />
          <span className={isChecked ? 'line-through' : 'text-night'}>{item.label}</span>
        </label>
        {canEdit && (
          <button
            type="button"
            onClick={() => send({ type: 'remove', id: item.id })}
            className="shrink-0 py-4 font-semibold text-night underline underline-offset-4"
          >
            Retirer <span className="sr-only">«&nbsp;{item.label}&nbsp;»</span>
          </button>
        )}
      </div>
      <div role="alert">
        {change.isError && (
          <p className="pb-4 font-semibold text-night">
            Ce changement n’est pas confirmé. Vérifier la connexion Internet, puis réessayer.
          </p>
        )}
      </div>
    </li>
  )
}

/** À quoi sert la liste, et qui la voit. */
export function ShoppingIntro() {
  return <p>Une seule liste pour toute la famille. Chacun ajoute et coche, même en même temps.</p>
}
