import { afterEach, expect, test, vi } from 'vitest'
import type { City } from './city'
import { loadCity, saveCity } from './cityStorage'

const lyon: City = {
  name: 'Lyon',
  region: '69',
  country: 'FR',
  latitude: 45.75,
  longitude: 4.85,
  timeZone: 'Europe/Paris',
}

afterEach(() => {
  vi.restoreAllMocks()
  localStorage.clear()
})

test('retrouve la ville enregistrée', () => {
  expect(loadCity()).toBeNull()
  expect(saveCity(lyon)).toBe(true)
  expect(loadCity()).toEqual(lyon)
})

test.each(['pas du JSON', '{}', 'null', JSON.stringify({ ...lyon, latitude: 200 })])(
  'ignore une valeur abîmée : %s',
  (value) => {
    localStorage.setItem('ramadan:city', value)
    expect(loadCity()).toBeNull()
  },
)

test('ne plante pas si le stockage est bloqué', () => {
  const blocked = () => {
    throw new DOMException('bloqué', 'SecurityError')
  }
  vi.spyOn(Storage.prototype, 'getItem').mockImplementation(blocked)
  vi.spyOn(Storage.prototype, 'setItem').mockImplementation(blocked)
  expect(saveCity(lyon)).toBe(false)
  expect(loadCity()).toBeNull()
})
