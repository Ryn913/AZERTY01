export type Item = { id: string; label: string; checked_at: string | null; created_at: string }

export type ShoppingChange =
  | { type: 'add'; id: string; label: string }
  | { type: 'check'; id: string; isChecked: boolean }
  | { type: 'remove'; id: string }

/** D'abord ce qui reste à acheter, le plus récent en haut. Ensuite ce qui est coché. */
export function sortItems(items: Item[]) {
  const newestFirst = (a: string, b: string) => (a < b ? 1 : a > b ? -1 : 0)
  return items.toSorted((a, b) => {
    if (a.checked_at && b.checked_at) return newestFirst(a.checked_at, b.checked_at)
    if (a.checked_at || b.checked_at) return a.checked_at ? 1 : -1
    return newestFirst(a.created_at, b.created_at)
  })
}

/** La liste après un changement accepté par la base, en attendant de la relire. */
export function applyChange(items: Item[], change: ShoppingChange, now: string): Item[] {
  const others = items.filter((item) => item.id !== change.id)
  switch (change.type) {
    case 'add':
      return [...others, { id: change.id, label: change.label, checked_at: null, created_at: now }]
    case 'check':
      return items.map((item) =>
        item.id === change.id ? { ...item, checked_at: change.isChecked ? now : null } : item,
      )
    case 'remove':
      return others
  }
}
