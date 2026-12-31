import { expect, test } from 'vitest'
import { getRamadanDays, RAMADAN_START } from './ramadan'

test('donne 30 jours à la suite, en passant de février à mars', () => {
  const days = getRamadanDays(RAMADAN_START)
  expect(days).toHaveLength(30)
  expect(new Set(days).size).toBe(30)
  expect(days[0]).toBe('2027-02-08')
  expect(days.slice(20, 22)).toEqual(['2027-02-28', '2027-03-01'])
  expect(days[29]).toBe('2027-03-09')
})

test('suit la date de début', () => {
  const days = getRamadanDays('2028-02-15')
  expect(days[0]).toBe('2028-02-15')
  expect(days[14]).toBe('2028-02-29') // année bissextile
  expect(days[29]).toBe('2028-03-15')
})
