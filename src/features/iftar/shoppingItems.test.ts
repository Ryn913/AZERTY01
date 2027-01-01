import { expect, test } from 'vitest'
import { applyChange, sortItems, type Item } from './shoppingItems'

const item = (id: string, minute: number, checkedMinute?: number): Item => ({
  id,
  label: `Exemple ${id}`,
  created_at: `2027-02-08T12:0${minute}:00+00:00`,
  checked_at: checkedMinute === undefined ? null : `2027-02-08T13:0${checkedMinute}:00+00:00`,
})
const ids = (items: Item[]) => items.map(({ id }) => id)

test('ce qui reste à acheter est en haut, ce qui est coché passe en bas', () => {
  const items = [item('ancien', 1), item('coché tôt', 2, 1), item('coché tard', 0, 5), item('récent', 3)]
  expect(ids(sortItems(items))).toEqual(['récent', 'ancien', 'coché tard', 'coché tôt'])
  expect(ids(items)[0]).toBe('ancien')
})

test('un changement ne touche qu’un seul article', () => {
  const items = [item('a', 1), item('b', 2)]
  const now = '2027-02-08T14:00:00+00:00'
  expect(applyChange(items, { type: 'check', id: 'a', isChecked: true }, now)).toEqual([
    { ...item('a', 1), checked_at: now },
    item('b', 2),
  ])
  expect(applyChange([item('a', 1, 3)], { type: 'check', id: 'a', isChecked: false }, now)).toEqual([item('a', 1)])
  expect(ids(applyChange(items, { type: 'remove', id: 'a' }, now))).toEqual(['b'])
  expect(ids(applyChange(items, { type: 'remove', id: 'déjà retiré' }, now))).toEqual(['a', 'b'])
})

test('un article ajouté deux fois avec le même identifiant n’apparaît qu’une fois', () => {
  const now = '2027-02-08T14:00:00+00:00'
  const added = applyChange([], { type: 'add', id: 'a', label: 'Exemple' }, now)
  expect(added).toEqual([{ id: 'a', label: 'Exemple', checked_at: null, created_at: now }])
  expect(applyChange(added, { type: 'add', id: 'a', label: 'Exemple' }, now)).toHaveLength(1)
})
