import { expect, test } from 'vitest'
import { applyPartChange, countParts, type Part, type SharedGoal } from './parts'

const NOW = '2027-02-10T18:00:00+00:00'
const part = (part_number: number, assigned_to: string | null, isRead = false): Part => ({
  part_number,
  assigned_to,
  completed_at: isRead ? '2027-02-09T18:00:00+00:00' : null,
})
const goal = (id: string, ...goal_parts: Part[]): SharedGoal => ({
  id,
  type: 'juz',
  title: `Exemple ${id}`,
  target: 30,
  start_date: '2027-02-08',
  end_date: '2027-03-09',
  is_active: true,
  goal_parts,
})

test('prendre, cocher et rendre ne touchent qu’une part d’un seul objectif', () => {
  const goals = [goal('a', part(1, 'proche')), goal('b')]
  const taken = applyPartChange(goals, { goalId: 'a', number: 2, type: 'take', userId: 'moi' }, NOW)
  expect(taken).toEqual([goal('a', part(1, 'proche'), part(2, 'moi')), goal('b')])

  const read = applyPartChange(taken, { goalId: 'a', number: 2, type: 'read', isRead: true }, NOW)
  expect(read[0]?.goal_parts).toEqual([part(1, 'proche'), { ...part(2, 'moi'), completed_at: NOW }])
  expect(applyPartChange(read, { goalId: 'a', number: 2, type: 'read', isRead: false }, NOW)).toEqual(taken)
  expect(applyPartChange(taken, { goalId: 'a', number: 2, type: 'giveBack' }, NOW)).toEqual(goals)
})

test('une part rendue entre-temps n’est pas recréée en la cochant', () => {
  const goals = [goal('a')]
  expect(applyPartChange(goals, { goalId: 'a', number: 3, type: 'read', isRead: true }, NOW)).toEqual(goals)
})

test('compte les parts lues et libres du groupe, avec celles des personnes parties', () => {
  expect(countParts(goal('a'))).toEqual({ read: 0, free: 30 })
  expect(countParts(goal('a', part(1, null, true), part(2, 'moi', true), part(3, 'proche')))).toEqual({
    read: 2,
    free: 27,
  })
})
