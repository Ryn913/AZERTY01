import { expect, test } from 'vitest'
import { getDayNumber, getRamadanDays, RAMADAN_START } from './ramadan'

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

test.each([
  ['la veille', '2027-02-07', 0],
  ['le premier jour', '2027-02-08', 1],
  ['après le changement de mois', '2027-03-01', 22],
  ['le dernier jour', '2027-03-09', 30],
  ['le lendemain', '2027-03-10', 31],
])('numérote les jours depuis le début : %s', (_name, date, number) => {
  expect(getDayNumber(date, RAMADAN_START)).toBe(number)
})
