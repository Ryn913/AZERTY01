import { expect, test } from 'vitest'
import { getRamadanDays } from '../prayer-times/ramadan'
import { currentWeek, splitWeeks, weekLabel } from './weeks'

const labels = (start: string) => splitWeeks(getRamadanDays(start)).map(weekLabel)

test('les semaines vont du lundi au dimanche', () => {
  expect(labels('2027-02-08')).toEqual([
    'Du 8 au 14 février',
    'Du 15 au 21 février',
    'Du 22 au 28 février',
    'Du 1 au 7 mars',
    'Du 8 au 9 mars',
  ])
})

test('un début décalé garde les mêmes semaines pour toute la famille', () => {
  expect(labels('2027-02-07')[0]).toBe('Le 7 février')
  expect(labels('2027-02-07')[1]).toBe('Du 8 au 14 février')
  expect(labels('2027-02-09')[0]).toBe('Du 9 au 14 février')
})

test('une semaine à cheval sur deux mois donne les deux', () => {
  expect(weekLabel(['2028-01-31', '2028-02-06'])).toBe('Du 31 janvier au 6 février')
})

test('montre la semaine en cours, la première avant le Ramadan, la dernière après', () => {
  const weeks = splitWeeks(getRamadanDays('2027-02-08'))
  expect(currentWeek(weeks, '2027-01-01')).toBe(0)
  expect(currentWeek(weeks, '2027-02-14')).toBe(0)
  expect(currentWeek(weeks, '2027-02-15')).toBe(1)
  expect(currentWeek(weeks, '2027-04-01')).toBe(4)
})
