import { afterEach, expect, test, vi } from 'vitest'
import { DEFAULT_SETTINGS, loadSettings, saveSettings, type Settings } from './settings'

const KEY = 'ramadan:settings'
const stored = () => JSON.parse(localStorage.getItem(KEY) ?? 'null') as unknown

afterEach(() => {
  vi.restoreAllMocks()
  localStorage.clear()
})

test('sans choix enregistré, donne les réglages d’origine', () => {
  expect(loadSettings()).toEqual(DEFAULT_SETTINGS)
})

test('retrouve tous les réglages enregistrés', () => {
  const settings: Settings = {
    method: 'morocco',
    suhoorMargin: 0,
    adjustments: { fajr: -30, isha: 30 },
    startShift: -1,
  }
  expect(saveSettings(settings)).toBe(true)
  expect(loadSettings()).toEqual(settings)
})

test('n’enregistre que les choix différents de l’origine', () => {
  saveSettings({ ...DEFAULT_SETTINGS, adjustments: { dhuhr: 5 } })
  expect(stored()).toEqual({ adjustments: { dhuhr: 5 } })

  saveSettings(DEFAULT_SETTINGS)
  expect(stored()).toEqual({})
  expect(loadSettings()).toEqual(DEFAULT_SETTINGS)
})

test.each([
  'pas du JSON',
  'null',
  '{"method":"inconnue"}',
  '{"suhoorMargin":-1}',
  '{"suhoorMargin":31}',
  '{"adjustments":{"fajr":31}}',
  '{"adjustments":{"fajr":1.5}}',
  '{"adjustments":{"inconnue":1}}',
  '{"startShift":2}',
])('ignore une valeur abîmée : %s', (value) => {
  localStorage.setItem(KEY, value)
  expect(loadSettings()).toEqual(DEFAULT_SETTINGS)
})

test('ne plante pas si le stockage est bloqué', () => {
  const blocked = () => {
    throw new DOMException('bloqué', 'SecurityError')
  }
  vi.spyOn(Storage.prototype, 'getItem').mockImplementation(blocked)
  vi.spyOn(Storage.prototype, 'setItem').mockImplementation(blocked)
  expect(saveSettings(DEFAULT_SETTINGS)).toBe(false)
  expect(loadSettings()).toEqual(DEFAULT_SETTINGS)
})
